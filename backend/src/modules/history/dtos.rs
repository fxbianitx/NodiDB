//! Contrato con `frontend/src/app/modules/history/types/history.types.ts` (`QueryHistoryEntry`).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: String,
    pub sql: String,
    pub connection_id: String,
    pub connection_name: String,
    pub connection_color: String,
    pub database: String,
    /// ISO 8601: también es el orden del historial.
    pub executed_at: String,
    /// Puede traer decimales (se mide en el navegador).
    pub duration_ms: f64,
    /// `success` | `error` | `cancelled`.
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub row_count: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
}
