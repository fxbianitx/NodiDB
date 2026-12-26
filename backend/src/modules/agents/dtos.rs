//! Lo que el backend pide a la interfaz cuando un agente o un enlace `nodidb://` quiere abrir algo.

use serde::{Deserialize, Serialize};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Operadores que entiende el visor de tablas (los mismos que `TableFilter` en el frontend).
pub const FILTER_OPERATORS: [&str; 13] =
    ["=", "<>", ">", "<", ">=", "<=", "LIKE", "ILIKE", "IN", "NOT IN", "IS NULL", "IS NOT NULL", "BETWEEN"];

/// Filtro del visor: siempre columna + operador + valor (enlazado como parámetro, nunca SQL libre).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenFilter {
    pub column: String,
    pub operator: String,
    #[serde(default)]
    pub value: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value2: Option<String>,
}

impl OpenFilter {
    /// Normaliza el operador (mayúsculas, espacios) y comprueba que el visor lo admite.
    pub fn validated(mut self) -> Result<Self, AppError> {
        let op = self.operator.split_whitespace().collect::<Vec<_>>().join(" ").to_uppercase();
        let op = if op == "!=" { "<>".to_string() } else { op };
        if !FILTER_OPERATORS.contains(&op.as_str()) {
            return Err(AppError::new(t!("agents.unsupportedFilterOperatorUseOneOf", operator = self.operator, allowed = FILTER_OPERATORS.join(", "))).with_code("VALIDATION"));
        }
        if self.column.trim().is_empty() {
            return Err(AppError::new(t!("agents.everyFilterNeedsAColumn")).with_code("VALIDATION"));
        }
        self.operator = op;
        Ok(self)
    }
}

/// Petición para la interfaz (evento `agent-open`).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum OpenRequest {
    /// Abrir una tabla (pestaña de datos) con filtros aplicados.
    #[serde(rename_all = "camelCase")]
    Table {
        connection_id: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        database: Option<String>,
        schema: String,
        table: String,
        filters: Vec<OpenFilter>,
        /// Condición SQL libre (solo desde agentes, validada antes en solo lectura): lo que los filtros no cubren.
        #[serde(rename = "where", skip_serializing_if = "Option::is_none")]
        where_sql: Option<String>,
    },
    /// Abrir el editor con un SQL escrito (no se ejecuta).
    #[serde(rename_all = "camelCase")]
    Query {
        connection_id: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        database: Option<String>,
        sql: String,
    },
    /// Aviso para el usuario (p. ej. un enlace a una conexión que no existe).
    Notice { message: String },
}
