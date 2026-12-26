//! Editor SQL y exportación sobre ClickHouse: una petición HTTP por sentencia.
//! Exportar (y los agentes) va siempre con `readonly=1` y la sentencia DENTRO de una subconsulta: solo puede ser
//! una consulta (SELECT/WITH); un `KILL`, un `INSERT INTO FUNCTION` o un DDL ahí son un error de sintaxis.

use std::time::Instant;

use serde_json::Value;

use super::client::{Client, Query, Reader};
use super::values::{display_type, to_json};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, RunQueryRequest};
use crate::modules::query::split::{split_statements_with, Dialect};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{RowSink, STREAM_BATCH};
use crate::modules::shared::i18n::t;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

/// Primera palabra de la sentencia, sin comentarios delante, en mayúsculas.
pub fn first_keyword(sql: &str) -> String {
    let mut s = sql.trim_start();
    loop {
        if let Some(rest) = s.strip_prefix("--").or_else(|| s.strip_prefix('#')) {
            s = rest.split_once('\n').map(|(_, r)| r).unwrap_or("").trim_start();
        } else if let Some(rest) = s.strip_prefix("/*") {
            s = rest.split_once("*/").map(|(_, r)| r).unwrap_or("").trim_start();
        } else {
            break;
        }
    }
    s.split(|c: char| !c.is_ascii_alphabetic()).next().unwrap_or("").to_ascii_uppercase()
}

pub struct Exec<'a> {
    pub client: &'a Client,
    pub database: &'a str,
    pub read_only: bool,
    pub timeout_sec: u64,
    /// Prefijo de `query_id`: cancelar mata las consultas que empiezan por él.
    pub query_id: &'a str,
}

impl Exec<'_> {
    pub fn query(&self, sql: &str, n: usize) -> Query {
        let mut q = Query::new(sql, self.database);
        q.read_only = self.read_only;
        q.query_id = format!("{}-{n}", self.query_id);
        if self.timeout_sec > 0 {
            q.settings.push(("max_execution_time", self.timeout_sec.to_string()));
        }
        q
    }
}

pub fn columns(r: &Reader) -> Vec<ColumnMeta> {
    r.names.iter().zip(r.types.iter()).map(|(n, t)| ColumnMeta { name: n.clone(), data_type: display_type(t) }).collect()
}

pub fn convert(row: Vec<Value>, types: &[String], cells: &mut Cells) -> Vec<Value> {
    row.into_iter().zip(types.iter()).map(|(v, t)| to_json(v, t, cells)).collect()
}

pub async fn run_statements(x: &Exec<'_>, req: &RunQueryRequest) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results = Vec::new();
    for (n, stmt) in split_statements_with(&req.sql, Dialect::MySql).into_iter().enumerate() {
        if x.read_only && first_keyword(&stmt.text) == "KILL" {
            return Err(AppError::new(t!("driver.theConnectionIsReadOnlyOther")).with_code("READ_ONLY"));
        }
        let started = Instant::now();
        let mut q = x.query(&stmt.text, n);
        // El servidor deja de producir filas al pasar el límite (cortar la lectura no para las consultas de escritura).
        q.settings.push(("max_result_rows", (req.offset + limit + 1).to_string()));
        q.settings.push(("result_overflow_mode", "break".into()));
        let mut r = Reader::new(x.client.send(&q).await?);
        let mut result = QueryResult {
            columns: Vec::new(),
            rows: Vec::new(),
            rows_affected: None,
            duration_ms: 0,
            truncated: false,
            statement: stmt.text.clone(),
            messages: Vec::new(),
        };
        if r.header().await? {
            result.columns = columns(&r);
            let mut cells = Cells::shown();
            let mut seen = 0u64;
            while let Some(row) = r.row().await? {
                seen += 1;
                if seen <= req.offset {
                    continue;
                }
                if result.rows.len() as u64 == limit {
                    result.truncated = true;
                    break;
                }
                result.rows.push(convert(row, &r.types, &mut cells));
            }
        } else if first_keyword(&stmt.text) == "INSERT" {
            result.rows_affected = written_rows(&r);
        }
        result.duration_ms = started.elapsed().as_millis() as u64;
        results.push(result);
    }
    Ok(results)
}

/// `X-ClickHouse-Summary: {"written_rows":"3", …}`.
fn written_rows(r: &Reader) -> Option<u64> {
    let summary = r.headers().get("X-ClickHouse-Summary")?.to_str().ok()?;
    let v: Value = serde_json::from_str(summary).ok()?;
    v.get("written_rows")?.as_str()?.parse().ok()
}

/// Consulta de lectura envuelta en una subconsulta (ver arriba).
pub fn read_only_query(sql: &str) -> String {
    let body = sql.trim().trim_end_matches(|c: char| c == ';' || c.is_whitespace());
    format!("SELECT * FROM (\n{body}\n)")
}

pub async fn stream(x: &Exec<'_>, sql: &str, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    let mut q = x.query(&read_only_query(sql), 0);
    q.read_only = true;
    let mut r = Reader::new(x.client.send(&q).await?);
    if !r.header().await? {
        return Err(AppError::no_rows_to_stream());
    }
    sink.columns(&columns(&r))?;
    let mut cells = sink.cells();
    let (mut batch, mut total) = (Vec::with_capacity(STREAM_BATCH), 0u64);
    while let Some(row) = r.row().await? {
        batch.push(convert(row, &r.types, &mut cells));
        if batch.len() == STREAM_BATCH {
            total += batch.len() as u64;
            sink.rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))?;
        }
    }
    total += batch.len() as u64;
    if !batch.is_empty() {
        sink.rows(batch)?;
    }
    Ok(total)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn palabra_inicial_sin_comentarios() {
        assert_eq!(first_keyword("  -- hola\n/* x */ kill query where 1"), "KILL");
        assert_eq!(first_keyword("# c\nINSERT INTO t VALUES (1)"), "INSERT");
        assert_eq!(read_only_query("SELECT 1;\n"), "SELECT * FROM (\nSELECT 1\n)");
    }
}
