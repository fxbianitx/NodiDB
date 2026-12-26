//! Conexión TCP con un arreglo para el handshake TLS en macOS.
//!
//! En TDS el handshake TLS viaja dentro de paquetes PRELOGIN (tipo 0x12). La TLS del sistema en macOS
//! escribe cada registro por separado (ClientKeyExchange, ChangeCipherSpec, Finished) y tiberius manda cada
//! uno en su propio paquete; SQL Server espera el vuelo entero en uno y corta la conexión («connection
//! closed via error»). Aquí se juntan los paquetes PRELOGIN seguidos en uno solo, que se envía cuando el
//! cliente pasa a leer la respuesta (como hace el cliente de Microsoft). Tras el handshake todo pasa tal cual.

use std::io;
use std::pin::Pin;
use std::task::{ready, Context, Poll};

use futures_util::io::{AsyncRead, AsyncWrite};

const HEADER: usize = 8;
const PRELOGIN: u8 = 0x12;
/// Estado «último paquete del mensaje».
const END_OF_MESSAGE: u8 = 0x01;

pub struct Coalesced<S> {
    inner: S,
    /// Paquete PRELOGIN acumulado (cabecera + datos) pendiente de enviar.
    pending: Vec<u8>,
    /// Bytes de `pending` ya enviados.
    sent: usize,
    /// Sigue el handshake: después ya no se toca nada.
    handshake: bool,
}

impl<S> Coalesced<S> {
    pub fn new(inner: S) -> Self {
        Self { inner, pending: Vec::new(), sent: 0, handshake: true }
    }
}

/// ¿`buf` es exactamente un paquete PRELOGIN completo?
fn whole_prelogin(buf: &[u8]) -> bool {
    buf.len() >= HEADER && buf[0] == PRELOGIN && u16::from_be_bytes([buf[2], buf[3]]) as usize == buf.len()
}

/// Añade `packet` al acumulado: la primera cabecera se conserva y se corrige su longitud.
fn merge(pending: &mut Vec<u8>, packet: &[u8]) {
    if pending.is_empty() {
        pending.extend_from_slice(packet);
    } else {
        pending.extend_from_slice(&packet[HEADER..]);
    }
    pending[1] = END_OF_MESSAGE;
    let len = (pending.len() as u16).to_be_bytes();
    pending[2] = len[0];
    pending[3] = len[1];
}

impl<S: AsyncWrite + Unpin> Coalesced<S> {
    /// Envía el paquete acumulado (si lo hay).
    fn poll_send_pending(&mut self, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        while self.sent < self.pending.len() {
            let n = ready!(Pin::new(&mut self.inner).poll_write(cx, &self.pending[self.sent..]))?;
            if n == 0 {
                return Poll::Ready(Err(io::ErrorKind::WriteZero.into()));
            }
            self.sent += n;
        }
        if !self.pending.is_empty() {
            ready!(Pin::new(&mut self.inner).poll_flush(cx))?;
            self.pending.clear();
            self.sent = 0;
        }
        Poll::Ready(Ok(()))
    }
}

impl<S: AsyncRead + AsyncWrite + Unpin> AsyncRead for Coalesced<S> {
    fn poll_read(self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut [u8]) -> Poll<io::Result<usize>> {
        let this = self.get_mut();
        // El cliente espera respuesta: el vuelo está completo.
        ready!(this.poll_send_pending(cx))?;
        Pin::new(&mut this.inner).poll_read(cx, buf)
    }
}

impl<S: AsyncWrite + Unpin> AsyncWrite for Coalesced<S> {
    fn poll_write(self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &[u8]) -> Poll<io::Result<usize>> {
        let this = self.get_mut();
        // Un paquete PRELOGIN de 64 KB no cabe en una cabecera: entonces se envía lo acumulado antes.
        if this.handshake && whole_prelogin(buf) && this.pending.len() + buf.len() < u16::MAX as usize {
            merge(&mut this.pending, buf);
            return Poll::Ready(Ok(buf.len()));
        }
        ready!(this.poll_send_pending(cx))?;
        if this.handshake && !whole_prelogin(buf) {
            this.handshake = false;
        }
        Pin::new(&mut this.inner).poll_write(cx, buf)
    }

    fn poll_flush(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        let this = self.get_mut();
        // Durante el handshake lo acumulado espera a la lectura; el resto se vacía.
        if this.handshake {
            return Poll::Ready(Ok(()));
        }
        Pin::new(&mut this.inner).poll_flush(cx)
    }

    fn poll_close(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        let this = self.get_mut();
        ready!(this.poll_send_pending(cx))?;
        Pin::new(&mut this.inner).poll_close(cx)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn packet(id: u8, payload: &[u8]) -> Vec<u8> {
        let len = ((HEADER + payload.len()) as u16).to_be_bytes();
        let mut p = vec![PRELOGIN, END_OF_MESSAGE, len[0], len[1], 0, 0, id, 0];
        p.extend_from_slice(payload);
        p
    }

    #[test]
    fn junta_los_paquetes_del_mismo_vuelo() {
        let mut pending = Vec::new();
        for (i, part) in [&b"abc"[..], b"de", b"f"].iter().enumerate() {
            let p = packet(i as u8 + 1, part);
            assert!(whole_prelogin(&p));
            merge(&mut pending, &p);
        }
        assert_eq!(pending.len(), HEADER + 6);
        assert_eq!(u16::from_be_bytes([pending[2], pending[3]]), 14);
        assert_eq!((pending[0], pending[1], pending[6]), (PRELOGIN, END_OF_MESSAGE, 1));
        assert_eq!(&pending[HEADER..], b"abcdef");
        // Un registro TLS normal (tras el handshake) no es un paquete PRELOGIN.
        assert!(!whole_prelogin(&[0x17, 3, 3, 0, 2, 0, 0, 0]));
    }
}
