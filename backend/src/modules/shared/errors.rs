//! Error común de todos los comandos. Llega a React como `{ message, key?, params?, code?, line?, position?, db?, notices? }`.

use std::collections::BTreeMap;

use serde::Serialize;

use super::db_message::DbMessage;
use super::i18n::{t, Text};

#[derive(Debug, thiserror::Error, Serialize)]
#[serde(rename_all = "camelCase")]
#[error("{message}")]
pub struct AppError {
    /// En el idioma actual o, si lo dice el servidor de base de datos, tal cual.
    pub message: String,
    /// Clave del catálogo (`backend/messages/`) y sus parámetros: con ellos el frontend pone el texto.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key: Option<&'static str>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub params: BTreeMap<&'static str, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position: Option<u32>,
    /// Mensaje estructurado del motor, si el error viene de la base de datos.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub db: Option<Box<DbMessage>>,
    /// Avisos que el motor emitió antes de fallar.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub notices: Vec<DbMessage>,
    /// Guardado de varias filas: posición (en la petición) de la fila que falló.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub row: Option<usize>,
}

#[allow(dead_code)]
impl AppError {
    pub fn new(text: impl Into<Text>) -> Self {
        let Text { key, params, message } = text.into();
        Self { message, key, params: params.into_iter().collect(), code: None, line: None, position: None, db: None, notices: Vec::new(), row: None }
    }

    /// El texto con su clave y parámetros, para volver a dar el mismo error.
    pub fn text(&self) -> Text {
        Text { key: self.key, params: self.params.iter().map(|(k, v)| (*k, v.clone())).collect(), message: self.message.clone() }
    }

    pub fn with_row(mut self, row: usize) -> Self {
        self.row = Some(row);
        self
    }

    /// Cambia el texto y conserva lo demás (código, línea, mensaje del motor).
    pub fn with_text(mut self, text: impl Into<Text>) -> Self {
        let Text { key, params, message } = text.into();
        self.message = message;
        self.key = key;
        self.params = params.into_iter().collect();
        self
    }

    pub fn with_code(mut self, code: impl Into<String>) -> Self {
        self.code = Some(code.into());
        self
    }

    /// Error de la base de datos: el texto, el código y el detalle salen del mensaje del motor.
    pub fn from_db(db: DbMessage) -> Self {
        let mut e = AppError::new(db.message.clone());
        e.code = db.code.clone();
        e.db = Some(Box::new(db));
        e
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        let text = match e.sqlite_error_code() {
            Some(rusqlite::ErrorCode::DiskFull) => t!("app.theDiskIsFull"),
            _ => t!("app.errorInTheLocalDatabase", e = e),
        };
        AppError::new(text).with_code("LOCAL_DB")
    }
}

impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        AppError::new(t!("app.invalidDataFormat", e = e)).with_code("INVALID_DATA")
    }
}

impl AppError {
    /// El motor aún no tiene driver en el backend: el frontend usa los datos de ejemplo.
    pub fn no_driver(engine: &str) -> Self {
        AppError::new(t!("app.theEngineDoesntHaveADriver", engine = engine)).with_code(NO_DRIVER)
    }

    /// El usuario canceló (consulta o exportación).
    pub fn cancelled() -> Self {
        AppError::new(t!("app.canceled")).with_code("CANCELLED")
    }

    /// La sentencia no devuelve filas (UPDATE, CREATE…): no hay nada que leer por lotes.
    pub fn no_rows_to_stream() -> Self {
        AppError::new(t!("app.theStatementReturnsNoRowsTheres")).with_code("VALIDATION")
    }
}

pub const NO_DRIVER: &str = "NO_DRIVER";
