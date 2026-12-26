//! JSON-RPC 2.0 de MCP. Solo herramientas (sin recursos ni prompts) y sin notificaciones del servidor.

use async_trait::async_trait;
use serde_json::{json, Value};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::tr;

/// Versiones del protocolo que se aceptan; si el cliente pide otra, se responde con la primera.
pub const PROTOCOL_VERSIONS: [&str; 4] = ["2025-06-18", "2025-11-25", "2025-03-26", "2024-11-05"];

/// Quien ofrece las herramientas (la app).
#[async_trait]
pub trait ToolHost: Send + Sync {
    fn tools(&self) -> Value;
    async fn call(&self, name: &str, args: Value) -> Result<Value, AppError>;
}

fn reply(id: Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

pub fn error(id: Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

/// Atiende un mensaje. `None` si no lleva respuesta (notificaciones o respuestas del cliente).
pub async fn handle(host: &dyn ToolHost, message: Value) -> Option<Value> {
    let Some(method) = message.get("method").and_then(Value::as_str) else {
        // Respuesta del cliente a algo que el servidor nunca pide, o mensaje sin método.
        return message.get("id").filter(|_| message.get("result").is_none() && message.get("error").is_none()).map(|id| error(id.clone(), -32600, &tr!("agents.invalidRequest")));
    };
    let id = message.get("id").cloned()?; // sin id = notificación (initialized, cancelled…)
    let params = message.get("params").cloned().unwrap_or(Value::Null);
    Some(match method {
        "initialize" => {
            let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or("");
            let version = PROTOCOL_VERSIONS.iter().find(|v| **v == asked).copied().unwrap_or(PROTOCOL_VERSIONS[0]);
            reply(
                id,
                json!({
                    "protocolVersion": version,
                    "capabilities": { "tools": { "listChanged": false } },
                    "serverInfo": { "name": "nodidb", "title": "NodiDB", "version": env!("CARGO_PKG_VERSION") },
                    "instructions": tr!("agents.nodiDBIsTheUsersDatabaseClient"),
                }),
            )
        }
        "ping" => reply(id, json!({})),
        "tools/list" => reply(id, json!({ "tools": host.tools() })),
        "tools/call" => {
            let Some(name) = params.get("name").and_then(Value::as_str) else {
                return Some(error(id, -32602, &tr!("agents.missingToolName")));
            };
            let args = params.get("arguments").cloned().unwrap_or(Value::Null);
            // Los fallos de la herramienta van en el resultado (isError) para que el agente los lea y corrija.
            let (text, is_error) = match host.call(name, args).await {
                Ok(v) => (v.to_string(), false),
                Err(e) => (error_text(&e), true),
            };
            reply(id, json!({ "content": [{ "type": "text", "text": text }], "isError": is_error }))
        }
        _ => error(id, -32601, &tr!("agents.unsupportedMethod", method = method)),
    })
}

fn error_text(e: &AppError) -> String {
    let mut text = e.message.clone();
    if let Some(code) = &e.code {
        text = format!("[{code}] {text}");
    }
    if let Some(db) = &e.db {
        if let Some(detail) = db.detail.as_deref().filter(|d| !d.is_empty()) {
            text.push_str(&tr!("agents.errorDetail", detail = detail));
        }
        if let Some(hint) = db.hint.as_deref().filter(|h| !h.is_empty()) {
            text.push_str(&tr!("agents.errorHint", hint = hint));
        }
    }
    text
}

/// Un mensaje o un lote (versiones antiguas del protocolo). `None` si no hay nada que responder.
pub async fn handle_body(host: &dyn ToolHost, body: Value) -> Option<Value> {
    match body {
        Value::Array(items) => {
            let mut out = Vec::new();
            for item in items {
                if let Some(r) = handle(host, item).await {
                    out.push(r);
                }
            }
            (!out.is_empty()).then_some(Value::Array(out))
        }
        single => handle(host, single).await,
    }
}
