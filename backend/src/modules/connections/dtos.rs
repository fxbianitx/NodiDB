//! Forma de las conexiones en el contrato con React (`frontend/.../connections/types/connection.types.ts`).
//!
//! El backend solo necesita entender unos pocos campos (id, nombre, secretos guardados, fechas). El resto
//! (host, puerto, parámetros del motor, SSL, SSH…) se guarda tal cual en `rest`, así un campo nuevo de un
//! motor no obliga a tocar Rust hasta que un driver lo use.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub id: String,
    pub name: String,
    pub engine: String,
    /// Nombres de los secretos que están en el llavero. El valor nunca sale del backend.
    #[serde(default)]
    pub saved_secrets: Vec<String>,
    pub created_at: String,
    pub last_used_at: Option<String>,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// Lo que envía el formulario al guardar.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionDraft {
    pub id: Option<String>,
    pub name: String,
    pub engine: String,
    /// Secretos escritos en el formulario (vacíos = no se cambian).
    #[serde(default)]
    pub secrets: HashMap<String, String>,
    /// false = no guardar secretos: se piden al conectar.
    #[serde(default)]
    pub save_secrets: bool,
    #[serde(default)]
    pub saved_secrets: Vec<String>,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// Fecha actual en ISO 8601 (como `new Date().toISOString()`).
pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
