use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Csv,
    Tsv,
    Json,
    Sql,
    Markdown,
    Xlsx,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    pub connection_id: String,
    /// Para cancelarla con `cancel_query` y para los avisos de progreso.
    pub export_id: String,
    pub database: String,
    /// UNA sentencia que devuelva filas.
    pub sql: String,
    pub format: ExportFormat,
    /// Ruta elegida en el diálogo de guardar.
    pub path: String,
    #[serde(default)]
    pub options: ExportOptions,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ExportOptions {
    /// CSV/TSV: primera fila con los nombres de columna.
    pub header: bool,
    /// SQL: tabla de destino de los INSERT, por partes (`["public", "orders"]`).
    pub table: Vec<String>,
}

impl Default for ExportOptions {
    fn default() -> Self {
        Self { header: true, table: Vec::new() }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSummary {
    pub rows: u64,
    pub bytes: u64,
    pub path: String,
    pub duration_ms: u64,
}
