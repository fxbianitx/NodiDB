//! Mensaje estándar de un motor de base de datos: errores, advertencias y avisos llegan a React con la misma
//! forma, sea cual sea el motor. El frontend lo explica con el catálogo de su motor.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Error,
    Warning,
    Notice,
    Info,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbMessage {
    /// Motor que lo emitió (`postgres`, `sqlite`…): decide qué catálogo lo explica.
    pub engine: String,
    pub severity: Severity,
    /// Código propio del motor: SQLSTATE en PostgreSQL (`23505`), nombre del código en SQLite (`SQLITE_CONSTRAINT_UNIQUE`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    /// Texto original del motor, sin traducir.
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hint: Option<String>,
    /// Dónde ocurrió (pila de funciones, línea de PL/pgSQL…).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub table: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub constraint: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data_type: Option<String>,
}

impl DbMessage {
    pub fn new(engine: &str, severity: Severity, message: impl Into<String>) -> Self {
        Self {
            engine: engine.to_string(),
            severity,
            code: None,
            message: message.into(),
            detail: None,
            hint: None,
            context: None,
            schema: None,
            table: None,
            column: None,
            constraint: None,
            data_type: None,
        }
    }
}
