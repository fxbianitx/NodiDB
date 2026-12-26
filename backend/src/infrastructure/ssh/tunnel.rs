//! El túnel en sí: sesión SSH + puerto local que reenvía cada conexión al servidor de base de datos.

use std::collections::HashMap;
use std::net::{Ipv4Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use russh::client::{self, Handle, Msg};
use russh::{Channel, Disconnect};
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinHandle;

use super::auth::authenticate;
use super::host_keys::HostKeyCheck;
use super::ssh_error;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::SshSettings;
use crate::modules::shared::i18n::{t, Text};

pub const DEFAULT_SSH_PORT: u16 = 22;

/// Lo que se espera a que el servidor SSH abra un canal. Si no contesta, la sesión se da por muerta.
const CHANNEL_TIMEOUT: Duration = Duration::from_secs(4);

/// Túnel abierto. Si la sesión SSH se corta (el equipo se suspendió, cambió la red…), se rehace sola con la siguiente
/// conexión. Al soltarlo se cierra el puerto local y la sesión.
pub struct SshTunnel {
    local: SocketAddr,
    link: Arc<Link>,
    listener: JoinHandle<()>,
}

/// Destino del túnel, visto desde el servidor SSH (`localhost` = la propia máquina del bastión).
#[derive(Clone)]
pub struct Target {
    pub host: String,
    pub port: u16,
}

/// La sesión SSH vigente y lo necesario para abrir otra.
struct Link {
    ssh: SshSettings,
    secrets: HashMap<String, String>,
    target: Target,
    known_hosts: PathBuf,
    timeout: Duration,
    session: tokio::sync::Mutex<Session>,
    /// Por qué no se pudo rehacer la última vez: el driver solo ve que le cierran la puerta.
    failure: Mutex<Option<Text>>,
}

type Session = Arc<Handle<HostKeyCheck>>;

impl SshTunnel {
    /// Conecta, verifica la huella del servidor, se autentica, comprueba que el bastión llega a la base de datos y
    /// abre el puerto local. `timeout` cubre todo eso.
    pub async fn open(
        ssh: &SshSettings,
        secrets: &HashMap<String, String>,
        target: Target,
        app_known_hosts: &Path,
        timeout: Duration,
    ) -> Result<Self, AppError> {
        if ssh.host.is_empty() || ssh.user.is_empty() {
            return Err(ssh_error(t!("ssh.fillInTheSshServerAnd")));
        }
        let session = connect_in_time(ssh, secrets, &target, app_known_hosts, timeout).await?;
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .map_err(|e| ssh_error(t!("ssh.couldntOpenTheTunnelsLocalPort", e = e)))?;
        let local = listener.local_addr().map_err(|e| ssh_error(e.to_string()))?;
        let link = Arc::new(Link {
            ssh: ssh.clone(),
            secrets: secrets.clone(),
            target,
            known_hosts: app_known_hosts.to_path_buf(),
            timeout,
            session: tokio::sync::Mutex::new(session),
            failure: Mutex::default(),
        });
        let listener = tokio::spawn(forward_all(listener, link.clone()));
        Ok(Self { local, link, listener })
    }

    /// Dirección local (127.0.0.1:puerto) a la que debe conectar el driver.
    pub fn local_addr(&self) -> SocketAddr {
        self.local
    }

    /// Si el túnel está caído, el motivo.
    pub fn failure(&self) -> Option<AppError> {
        self.link.failure.lock().unwrap_or_else(|e| e.into_inner()).clone().map(ssh_error)
    }

    pub async fn close(&self) {
        self.listener.abort();
        let session = self.link.session.lock().await.clone();
        let _ = tokio::time::timeout(CHANNEL_TIMEOUT, session.disconnect(Disconnect::ByApplication, "", "es")).await;
    }
}

impl Drop for SshTunnel {
    fn drop(&mut self) {
        self.listener.abort();
        // Sin más referencias a la sesión, russh la cierra al terminar su tarea.
    }
}

impl Link {
    /// Canal hasta la base de datos. Si la sesión ya no contesta, se abre otra y se prueba una vez más.
    async fn channel(&self, peer: SocketAddr) -> Result<Channel<Msg>, AppError> {
        let session = self.session.lock().await.clone();
        match self.open_channel(&session, peer).await {
            Err(Dropped::Session) => {}
            Err(Dropped::Refused(e)) => return Err(e),
            Ok(channel) => return Ok(channel),
        }
        let session = self.renew(&session).await?;
        self.open_channel(&session, peer).await.map_err(|e| match e {
            Dropped::Refused(e) => e,
            Dropped::Session => ssh_error(t!("ssh.theTunnelWasLost", host = self.ssh.host)),
        })
    }

    async fn open_channel(&self, session: &Session, peer: SocketAddr) -> Result<Channel<Msg>, Dropped> {
        if session.is_closed() {
            return Err(Dropped::Session);
        }
        let t = &self.target;
        let opening = session.channel_open_direct_tcpip(t.host.clone(), t.port as u32, peer.ip().to_string(), peer.port() as u32);
        match tokio::time::timeout(CHANNEL_TIMEOUT, opening).await {
            Ok(Ok(channel)) => Ok(channel),
            // El servidor SSH contesta, pero no llega a la base de datos: con otra sesión pasaría lo mismo.
            Ok(Err(russh::Error::ChannelOpenFailure(reason))) => {
                Err(Dropped::Refused(ssh_error(t!("ssh.connectedToTheSshServerBut", host = t.host, port = t.port, e = format!("{reason:?}")))))
            }
            Ok(Err(_)) | Err(_) => Err(Dropped::Session),
        }
    }

    /// Abre otra sesión, salvo que otra conexión ya la haya cambiado mientras se esperaba.
    async fn renew(&self, dead: &Session) -> Result<Session, AppError> {
        let mut current = self.session.lock().await;
        if Arc::ptr_eq(&current, dead) {
            *current = connect_in_time(&self.ssh, &self.secrets, &self.target, &self.known_hosts, self.timeout).await?;
        }
        Ok(current.clone())
    }
}

/// Por qué no se abrió un canal.
enum Dropped {
    Session,
    Refused(AppError),
}

async fn connect_in_time(
    ssh: &SshSettings,
    secrets: &HashMap<String, String>,
    target: &Target,
    app_known_hosts: &Path,
    timeout: Duration,
) -> Result<Session, AppError> {
    let port = if ssh.port == 0 { DEFAULT_SSH_PORT } else { ssh.port };
    match tokio::time::timeout(timeout, connect(ssh, port, secrets, target, app_known_hosts)).await {
        Ok(result) => Ok(Arc::new(result?)),
        Err(_) => Err(ssh_error(t!("ssh.theSshServerDidntRespondIn", host = ssh.host, port = port, secs = timeout.as_secs()))),
    }
}

async fn connect(
    ssh: &SshSettings,
    port: u16,
    secrets: &HashMap<String, String>,
    target: &Target,
    app_known_hosts: &Path,
) -> Result<Handle<HostKeyCheck>, AppError> {
    let config = Arc::new(client::Config {
        // Mantiene viva la sesión aunque no haya consultas (routers y firewalls cortan conexiones inactivas).
        keepalive_interval: Some(Duration::from_secs(10)),
        keepalive_max: 3,
        nodelay: true,
        ..Default::default()
    });
    let rejected = Arc::new(Mutex::new(None));
    let check = HostKeyCheck {
        host: ssh.host.clone(),
        port,
        app_known_hosts: app_known_hosts.to_path_buf(),
        rejected: rejected.clone(),
    };
    let mut session = match client::connect(config, (ssh.host.as_str(), port), check).await {
        Ok(s) => s,
        Err(e) => {
            if let Some(reason) = rejected.lock().unwrap_or_else(|e| e.into_inner()).take() {
                return Err(ssh_error(reason));
            }
            return Err(ssh_error(match e {
                russh::Error::IO(io) => t!("ssh.couldntConnectToTheSshServer", host = ssh.host, port = port, io = io),
                other => t!("ssh.theSshConnectionToFailed", host = ssh.host, port = port, other = other),
            }));
        }
    };
    authenticate(&mut session, ssh, secrets).await?;
    // Comprueba ya que el bastión llega a la base de datos: si no, el error del driver sería confuso.
    match session.channel_open_direct_tcpip(target.host.clone(), target.port as u32, "127.0.0.1", 0).await {
        Ok(channel) => {
            let _ = channel.close().await;
        }
        Err(e) => {
            return Err(ssh_error(t!("ssh.connectedToTheSshServerBut", host = target.host, port = target.port, e = e)))
        }
    }
    Ok(session)
}

/// Acepta conexiones en el puerto local y las reenvía, cada una por su propio canal SSH.
async fn forward_all(listener: TcpListener, link: Arc<Link>) {
    while let Ok((socket, peer)) = listener.accept().await {
        let link = link.clone();
        tokio::spawn(async move {
            let _ = forward(socket, peer, &link).await;
        });
    }
}

async fn forward(mut socket: TcpStream, peer: SocketAddr, link: &Link) -> std::io::Result<()> {
    let _ = socket.set_nodelay(true);
    let channel = link.channel(peer).await;
    *link.failure.lock().unwrap_or_else(|e| e.into_inner()) = channel.as_ref().err().map(AppError::text);
    let mut stream = channel.map_err(std::io::Error::other)?.into_stream();
    tokio::io::copy_bidirectional(&mut socket, &mut stream).await?;
    Ok(())
}
