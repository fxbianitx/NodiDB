//! Transporte HTTP de MCP: `POST /mcp` en 127.0.0.1 con la clave del usuario. Sin SSE (solo respuestas JSON),
//! que el protocolo permite y todos los clientes entienden.

use std::convert::Infallible;
use std::net::Ipv4Addr;
use std::sync::Arc;

use http_body_util::{BodyExt, Full, Limited};
use hyper::body::{Bytes, Incoming};
use hyper::header::{HeaderValue, ALLOW, AUTHORIZATION, CONTENT_TYPE, ORIGIN};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Method, Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use serde_json::Value;
use tokio::net::TcpListener;
use tokio_util::sync::CancellationToken;

use super::protocol::{error, handle_body, ToolHost};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr};

pub const PATH: &str = "/mcp";
/// Peticiones más grandes se rechazan (una consulta SQL nunca se acerca).
const MAX_BODY: usize = 4 * 1024 * 1024;

/// Servidor en marcha. Se para con `stop` (o al soltarlo).
pub struct McpHttpServer {
    shutdown: CancellationToken,
    accept: Option<tokio::task::JoinHandle<()>>,
    pub port: u16,
}

impl McpHttpServer {
    /// Para y espera a que se suelte el puerto (para poder volver a abrirlo enseguida).
    pub async fn stop(mut self) {
        self.shutdown.cancel();
        if let Some(task) = self.accept.take() {
            let _ = task.await;
        }
    }
}

impl Drop for McpHttpServer {
    fn drop(&mut self) {
        self.shutdown.cancel();
    }
}

/// Escucha solo en 127.0.0.1: nada fuera de este equipo puede llegar.
pub async fn start(host: Arc<dyn ToolHost>, port: u16, token: String) -> Result<McpHttpServer, AppError> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await.map_err(|e| {
        AppError::new(t!("agents.couldntOpenPortForAgentsTry", port = port, e = e)).with_code("AGENT_PORT")
    })?;
    let port = listener.local_addr().map(|a| a.port()).unwrap_or(port);
    let shutdown = CancellationToken::new();
    let stop = shutdown.clone();
    let token: Arc<str> = token.into();
    let accept = tokio::spawn(async move {
        loop {
            let accepted = tokio::select! {
                _ = stop.cancelled() => break,
                accepted = listener.accept() => accepted,
            };
            let Ok((stream, _)) = accepted else { continue };
            let (host, token, stop) = (host.clone(), token.clone(), stop.clone());
            tokio::spawn(async move {
                let service = service_fn(move |req| respond(host.clone(), token.clone(), req));
                let conn = http1::Builder::new().serve_connection(TokioIo::new(stream), service);
                tokio::select! {
                    _ = conn => {}
                    _ = stop.cancelled() => {}
                }
            });
        }
    });
    Ok(McpHttpServer { shutdown, accept: Some(accept), port })
}

fn plain(status: StatusCode, text: &str) -> Response<Full<Bytes>> {
    let mut r = Response::new(Full::new(Bytes::from(text.to_string())));
    *r.status_mut() = status;
    r.headers_mut().insert(CONTENT_TYPE, HeaderValue::from_static("text/plain; charset=utf-8"));
    r
}

fn json_response(status: StatusCode, body: &Value) -> Response<Full<Bytes>> {
    let mut r = Response::new(Full::new(Bytes::from(body.to_string())));
    *r.status_mut() = status;
    r.headers_mut().insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
    r
}

/// Comparación en tiempo constante (no revela cuántos caracteres coinciden).
fn same(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

pub fn authorized(header: Option<&str>, token: &str) -> bool {
    let given = header.and_then(|h| h.strip_prefix("Bearer ").or_else(|| h.strip_prefix("bearer "))).map(str::trim);
    !token.is_empty() && given.is_some_and(|g| same(g.as_bytes(), token.as_bytes()))
}

/// Una página web no debe poder hablar con el servidor (DNS rebinding): solo sin Origin o desde localhost.
pub fn origin_allowed(origin: Option<&str>) -> bool {
    let Some(origin) = origin else { return true };
    let Ok(url) = url::Url::parse(origin) else { return false };
    matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"))
}

async fn respond(host: Arc<dyn ToolHost>, token: Arc<str>, req: Request<Incoming>) -> Result<Response<Full<Bytes>>, Infallible> {
    if req.uri().path() != PATH {
        return Ok(plain(StatusCode::NOT_FOUND, &tr!("agents.pathNotFoundNodiDBsMcpServer")));
    }
    if !origin_allowed(req.headers().get(ORIGIN).and_then(|v| v.to_str().ok())) {
        return Ok(plain(StatusCode::FORBIDDEN, &tr!("agents.originNotAllowed")));
    }
    if !authorized(req.headers().get(AUTHORIZATION).and_then(|v| v.to_str().ok()), &token) {
        return Ok(plain(StatusCode::UNAUTHORIZED, &tr!("agents.theNodiDBKeyIsMissingOr")));
    }
    if req.method() != Method::POST {
        let mut r = plain(StatusCode::METHOD_NOT_ALLOWED, &tr!("agents.postOnly"));
        r.headers_mut().insert(ALLOW, HeaderValue::from_static("POST"));
        return Ok(r);
    }
    let body = match Limited::new(req.into_body(), MAX_BODY).collect().await {
        Ok(b) => b.to_bytes(),
        Err(_) => return Ok(plain(StatusCode::PAYLOAD_TOO_LARGE, &tr!("agents.requestTooLarge"))),
    };
    let Ok(message) = serde_json::from_slice::<Value>(&body) else {
        return Ok(json_response(StatusCode::BAD_REQUEST, &error(Value::Null, -32700, &tr!("agents.invalidJson"))));
    };
    Ok(match handle_body(host.as_ref(), message).await {
        Some(reply) => json_response(StatusCode::OK, &reply),
        None => plain(StatusCode::ACCEPTED, ""),
    })
}
