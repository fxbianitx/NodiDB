//! Un archivo por formato. Añadir uno = crear su escritor y registrarlo en `writer`.

mod delimited;
mod json;
mod markdown;
mod sql;
mod xlsx;

use std::collections::HashSet;
use std::fs::File;
use std::io::BufWriter;
use std::sync::Arc;

use serde_json::Value;

use super::dtos::{ExportFormat, ExportRequest};
use crate::modules::query::cells::plain;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;
use crate::modules::shared::i18n::t;

/// Escribe el archivo según llegan los lotes.
pub trait FormatWriter: Send {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError>;
    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError>;
    fn finish(self: Box<Self>) -> Result<(), AppError>;
}

/// `session`: para citar nombres y textos como el motor (INSERT).
pub fn writer(req: &ExportRequest, session: Arc<dyn DbSession>) -> Result<Box<dyn FormatWriter>, AppError> {
    Ok(match req.format {
        ExportFormat::Csv => Box::new(delimited::Delimited::new(create(&req.path)?, b',', req.options.header)),
        ExportFormat::Tsv => Box::new(delimited::Delimited::new(create(&req.path)?, b'\t', req.options.header)),
        ExportFormat::Json => Box::new(json::Json::new(create(&req.path)?)),
        ExportFormat::Markdown => Box::new(markdown::Markdown::new(create(&req.path)?)),
        ExportFormat::Sql => Box::new(sql::Inserts::new(create(&req.path)?, &req.options.table, session)),
        ExportFormat::Xlsx => Box::new(xlsx::Xlsx::new(&req.path)),
    })
}

fn create(path: &str) -> Result<BufWriter<File>, AppError> {
    File::create(path)
        .map(|f| BufWriter::with_capacity(256 * 1024, f))
        .map_err(|e| AppError::new(t!("export.couldntCreate", path = path.trim_end_matches(super::PART), e = e)).with_code("EXPORT"))
}

/// Nombres sin repetir (`x`, `x_2`…): en un objeto JSON, la segunda columna `x` taparía a la primera.
pub fn unique_names(columns: &[ColumnMeta]) -> Vec<String> {
    let mut used: HashSet<String> = columns.iter().map(|c| c.name.clone()).collect();
    let mut seen = HashSet::new();
    let mut unique = |name: &String| {
        if seen.insert(name.clone()) {
            return name.clone();
        }
        let free = (2..).map(|n| format!("{name}_{n}")).find(|n| !used.contains(n)).unwrap_or_default();
        used.insert(free.clone());
        free
    };
    columns.iter().map(|c| unique(&c.name)).collect()
}

pub fn io_error(e: std::io::Error) -> AppError {
    AppError::new(t!("export.couldntWriteTheFile", e = e)).with_code("EXPORT")
}

/// Texto de una celda: NULL vacío, números y booleanos tal cual, JSON (objetos/listas) compacto y binario como `0x…`.
pub fn cell_text(v: &Value) -> String {
    match plain(v).as_ref() {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}
