//! Editor SQL y exportación sobre libSQL. Todo el script va en el mismo stream (BEGIN … COMMIT funciona).
//! Solo lectura: antes de ejecutar, `describe` (SQLite, sin ejecutar) debe decir que la sentencia no escribe.
//! Exportar (y los agentes) va SIEMPRE dentro de una subconsulta y con ese mismo `describe`.

use std::time::Instant;

use serde_json::Value;

use super::client::{Client, Cursor};
use super::values::{to_json, value_type};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, RunQueryRequest};
use crate::modules::query::split::{first_keyword, split_statements};
use crate::modules::query::transactions;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{RowSink, STREAM_BATCH};
use crate::modules::shared::i18n::t;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

fn read_only_error() -> AppError {
    AppError::new(t!("driver.theConnectionIsReadOnlyThis")).with_code("READ_ONLY")
}

/// Comprueba con `describe` que `sql` no escribe. ATTACH/DETACH cuentan como lectura en SQLite, pero abren
/// otros archivos del servidor: tampoco se permiten.
pub async fn ensure_read_only(c: &Client, baton: Option<String>, sql: &str) -> Result<Option<String>, AppError> {
    if matches!(first_keyword(sql).as_str(), "ATTACH" | "DETACH") {
        return Err(read_only_error());
    }
    let (read_only, baton) = c.describe(baton, sql).await?;
    if !read_only {
        c.close(baton).await;
        return Err(read_only_error());
    }
    Ok(baton)
}

pub fn columns(cur: &Cursor, first: Option<&Vec<Value>>) -> Vec<ColumnMeta> {
    cur.cols
        .iter()
        .enumerate()
        .map(|(i, (name, decl))| ColumnMeta {
            name: name.clone(),
            data_type: if decl.is_empty() { first.and_then(|r| r.get(i)).map(value_type).unwrap_or("").to_string() } else { decl.clone() },
        })
        .collect()
}

pub fn convert(row: &[Value], cells: &mut Cells) -> Vec<Value> {
    row.iter().map(|v| to_json(v, cells)).collect()
}

pub async fn run_statements(c: &Client, req: &RunQueryRequest, read_only: bool) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let statements = split_statements(&req.sql);
    let mut results = Vec::new();
    let mut baton: Option<String> = None;
    // Sentencias que pueden abrir una transacción: desde ahí se pregunta al servidor si sigue abierta.
    let (mut watch, mut open) = (false, false);
    let outcome = async {
        for (n, stmt) in statements.iter().enumerate() {
            let started = Instant::now();
            if read_only {
                baton = ensure_read_only(c, baton.take(), &stmt.text).await?;
            }
            let mut cur = c.cursor(baton.take(), &stmt.text, &[]).await?;
            let mut cells = Cells::shown();
            let (mut rows, mut raw_first, mut seen, mut truncated) = (Vec::new(), None, 0u64, false);
            loop {
                let row = match cur.row().await {
                    Ok(Some(row)) => row,
                    Ok(None) => break,
                    Err(e) => {
                        baton = cur.baton.take();
                        return Err(e);
                    }
                };
                seen += 1;
                if seen <= req.offset {
                    continue;
                }
                if rows.len() as u64 == limit {
                    truncated = true;
                    break;
                }
                if raw_first.is_none() {
                    raw_first = Some(row.clone());
                }
                rows.push(convert(&row, &mut cells));
            }
            let cols = columns(&cur, raw_first.as_ref());
            let has_rows = !cols.is_empty();
            // Si quedan sentencias, se termina de leer para poder seguir en el mismo stream.
            let affected = if truncated && n + 1 == statements.len() {
                None
            } else {
                let affected = cur.affected;
                baton = cur.finish().await?;
                affected
            };
            results.push(QueryResult {
                columns: cols,
                rows,
                rows_affected: if has_rows { None } else { affected },
                duration_ms: started.elapsed().as_millis() as u64,
                truncated,
                statement: stmt.text.clone(),
                messages: Vec::new(),
            });
            watch |= transactions::may_open(&stmt.text);
            if watch && baton.is_some() {
                (open, baton) = c.in_transaction(baton.take()).await?;
            }
        }
        Ok::<(), AppError>(())
    }
    .await;
    // Al cerrar el stream, el servidor deshace lo que quedara abierto.
    c.close(baton).await;
    let outcome = outcome.map(|_| results);
    if open { transactions::rolled_back(outcome, "libsql", &req.sql) } else { outcome }
}

/// Consulta de lectura envuelta en una subconsulta: solo puede ser SELECT/WITH/VALUES.
pub fn read_only_query(sql: &str) -> String {
    let body = sql.trim().trim_end_matches(|c: char| c == ';' || c.is_whitespace());
    format!("SELECT * FROM (\n{body}\n)")
}

pub async fn stream(c: &Client, sql: &str, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    let wrapped = read_only_query(sql);
    let baton = ensure_read_only(c, None, &wrapped).await?;
    let mut cur = c.cursor(baton, &wrapped, &[]).await?;
    let mut batch = Vec::with_capacity(STREAM_BATCH);
    let mut cells = sink.cells();
    let (mut total, mut sent_columns) = (0u64, false);
    let result = async {
        while let Some(row) = cur.row().await? {
            if !sent_columns {
                sink.columns(&columns(&cur, Some(&row)))?;
                sent_columns = true;
            }
            batch.push(convert(&row, &mut cells));
            if batch.len() == STREAM_BATCH {
                total += batch.len() as u64;
                sink.rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))?;
            }
        }
        if !sent_columns {
            if cur.cols.is_empty() {
                return Err(AppError::no_rows_to_stream());
            }
            sink.columns(&columns(&cur, None))?;
        }
        total += batch.len() as u64;
        if !batch.is_empty() {
            sink.rows(std::mem::take(&mut batch))?;
        }
        Ok(total)
    }
    .await;
    let baton = cur.baton.clone();
    c.close(baton).await;
    result
}
