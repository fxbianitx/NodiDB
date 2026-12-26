use crate::modules::shared::db_message::DbMessage;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone)]
pub struct RunQueryRequest {
    pub database: String,
    pub sql: String,
    /// None = sin límite.
    pub limit: Option<u64>,
    pub offset: u64,
    pub timeout_sec: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnMeta {
    pub name: String,
    pub data_type: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryResult {
    pub columns: Vec<ColumnMeta>,
    /// Filas posicionales, alineadas con `columns`.
    pub rows: Vec<Vec<Value>>,
    /// Sentencias sin filas (UPDATE…).
    pub rows_affected: Option<u64>,
    pub duration_ms: u64,
    pub truncated: bool,
    pub statement: String,
    /// Advertencias y avisos del motor durante la sentencia (RAISE NOTICE, WARNING…).
    pub messages: Vec<DbMessage>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunQueryResponse {
    pub run_id: String,
    pub results: Vec<QueryResult>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TableFilter {
    pub column: String,
    pub operator: String,
    pub value: String,
    pub value2: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OrderBy {
    pub column: String,
    pub direction: String,
}

#[derive(Debug, Clone)]
pub struct TableDataRequest {
    pub database: String,
    pub schema: String,
    pub table: String,
    pub filters: Vec<TableFilter>,
    pub raw_where: Option<String>,
    pub order_by: Option<OrderBy>,
    pub limit: u64,
    pub offset: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableDataResponse {
    pub result: QueryResult,
    /// La misma consulta (filtros y orden, valores escritos) sin paginar: para exportar la tabla entera.
    pub export_statement: String,
}

/// Estimación del plan (EXPLAIN, sin ejecutar): cuántas filas recorrerá la consulta sin índice.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryEstimate {
    /// Filas que se leerán recorriendo tablas enteras (suma de `full_scans`).
    pub scanned_rows: f64,
    pub full_scans: Vec<FullScan>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FullScan {
    pub table: String,
    pub rows: f64,
}
