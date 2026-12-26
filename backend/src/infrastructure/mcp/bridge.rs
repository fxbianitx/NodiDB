//! `nodidb mcp`: puente para clientes MCP que lanzan el servidor como proceso (stdio), p. ej. Claude Desktop.
//! Lee mensajes JSON-RPC por la entrada estándar (uno por línea), los manda al servidor HTTP de la app abierta y
//! escribe las respuestas por la salida estándar. La app tiene que estar abierta con los agentes activados.

use std::io::{BufRead, Write};
use std::net::Ipv4Addr;
use std::path::Path;

use http_body_util::{BodyExt, Full};
use hyper::body::Bytes;
use hyper::{Request, StatusCode};
use hyper_util::rt::TokioIo;
use serde_json::Value;
use tokio::net::TcpStream;

use super::http::PATH;
use super::protocol::error;
use crate::modules::agents::settings::AgentSettings;
use crate::modules::shared::i18n::{set_language, tr, Lang};
use crate::infrastructure::storage::language_file;

/// Bucle del puente. Devuelve el código de salida del proceso.
pub fn run(settings_file: &Path) -> i32 {
    let Ok(runtime) = tokio::runtime::Builder::new_current_thread().enable_all().build() else { return 1 };
    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        // Se releen en cada mensaje: activar o cambiar la clave en la app no obliga a reiniciar el cliente.
        let settings = AgentSettings::load(settings_file);
        set_language(settings_file.parent().map_or(Lang::Es, language_file::load));
        let out = runtime.block_on(forward(&settings, &line));
        if let Some(text) = out {
            if writeln!(stdout, "{text}").and_then(|_| stdout.flush()).is_err() {
                break;
            }
        }
    }
    0
}

/// Ids de las peticiones del mensaje (para responder con error si la app no contesta).
fn request_ids(line: &str) -> Vec<Value> {
    let ids = |v: &Value| v.get("method").and(v.get("id")).cloned();
    match serde_json::from_str::<Value>(line) {
        Ok(Value::Array(items)) => items.iter().filter_map(ids).collect(),
        Ok(v) => ids(&v).into_iter().collect(),
        Err(_) => vec![Value::Null],
    }
}

fn failure(line: &str, message: &str) -> Option<String> {
    let errors: Vec<Value> = request_ids(line).into_iter().map(|id| error(id, -32000, message)).collect();
    match errors.len() {
        0 => None,
        1 => Some(errors[0].to_string()),
        _ => Some(Value::Array(errors).to_string()),
    }
}

pub(super) async fn forward(settings: &AgentSettings, line: &str) -> Option<String> {
    if !settings.enabled {
        return failure(line, &tr!("agents.agentsAreTurnedOffInNodiDB"));
    }
    match post(settings, line).await {
        Ok((StatusCode::ACCEPTED, _)) => None,
        Ok((StatusCode::OK, body)) => Some(body.trim().to_string()).filter(|b| !b.is_empty()),
        Ok((StatusCode::UNAUTHORIZED, _)) => failure(line, &tr!("agents.nodiDBRejectedTheKeyCopyThe")),
        Ok((status, body)) => failure(line, &tr!("agents.nodiDBResponded", status = status, body = body)),
        Err(_) => failure(line, &tr!("agents.nodiDBIsntOpenOpenItWith")),
    }
}

async fn post(settings: &AgentSettings, body: &str) -> Result<(StatusCode, String), Box<dyn std::error::Error + Send + Sync>> {
    let stream = TcpStream::connect((Ipv4Addr::LOCALHOST, settings.port)).await?;
    let (mut sender, conn) = hyper::client::conn::http1::handshake(TokioIo::new(stream)).await?;
    tokio::spawn(conn);
    let req = Request::post(PATH)
        .header("host", format!("127.0.0.1:{}", settings.port))
        .header("content-type", "application/json")
        .header("accept", "application/json, text/event-stream")
        .header("authorization", format!("Bearer {}", settings.token))
        .body(Full::new(Bytes::from(body.to_string())))?;
    let res = sender.send_request(req).await?;
    let status = res.status();
    let bytes = res.into_body().collect().await?.to_bytes();
    Ok((status, String::from_utf8_lossy(&bytes).into_owned()))
}
