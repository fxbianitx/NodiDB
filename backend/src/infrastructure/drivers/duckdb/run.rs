//! Editor SQL y exportación sobre DuckDB. Cada sentencia pasa por `guard::prepare_one` (una sola, nunca
//! sentencias ocultas); exportar, además, va envuelta en `guard::read_only_query` y en una transacción que se deshace.

use std::time::Instant;

use ::duckdb::types::Value as Dv;
use ::duckdb::{Connection, Params, Statement as DuckStatement};
use serde_json::Value;

use super::errors::duckdb_error;
use super::guard::{prepare_one, read_only_query};
use super::values::{to_json, type_name};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, RunQueryRequest};
use crate::modules::query::split::{split_statements, Statement};
use crate::modules::query::transactions;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::STREAM_BATCH;
use crate::modules::shared::i18n::tr;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

pub fn run_statements(c: &Connection, req: &RunQueryRequest) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results = Vec::new();
    let mut watch = false;
    for stmt in split_statements(&req.sql) {
        let started = Instant::now();
        let mut result = run_one(c, &stmt, limit, req.offset).map_err(|mut e| {
            // En DuckDB un error dentro de BEGIN deja la transacción abortada y todo lo siguiente fallaría
            // («please ROLLBACK»): se deshace aquí y se avisa. Sin transacción, ROLLBACK falla y no pasa nada
            // (`is_autocommit()` del crate siempre dice `true`, no sirve para saberlo).
            if c.execute_batch("ROLLBACK").is_ok() {
                let text = e.message.clone() + &tr!("driver.theOpenTransactionWasRolledBack");
                e = e.with_text(text);
            }
            e
        })?;
        result.duration_ms = started.elapsed().as_millis() as u64;
        results.push(result);
        watch |= transactions::may_open(&stmt.text);
    }
    if watch && c.execute_batch("ROLLBACK").is_ok() {
        return transactions::rolled_back(Ok(results), "duckdb", &req.sql);
    }
    Ok(results)
}

/// INSERT/UPDATE/DELETE sin RETURNING: DuckDB devuelve una fila «Count»; se muestra como filas afectadas.
fn is_plain_dml(sql: &str) -> bool {
    let first = sql.trim_start().split(|c: char| !c.is_ascii_alphabetic()).next().unwrap_or("").to_ascii_uppercase();
    matches!(first.as_str(), "INSERT" | "UPDATE" | "DELETE") && !sql.to_ascii_uppercase().contains("RETURNING")
}

fn run_one(c: &Connection, stmt: &Statement, limit: u64, offset: u64) -> Result<QueryResult, AppError> {
    let mut prepared = prepare_one(c, &stmt.text)?;
    let empty = |rows_affected| QueryResult {
        columns: Vec::new(),
        rows: Vec::new(),
        rows_affected,
        duration_ms: 0,
        truncated: false,
        statement: stmt.text.clone(),
        messages: Vec::new(),
    };
    if is_plain_dml(&stmt.text) {
        let n = prepared.execute([]).map_err(duckdb_error)?;
        return Ok(empty(Some(n as u64)));
    }
    let (columns, rows, truncated) = read_rows(&mut prepared, [], limit, offset)?;
    if columns.is_empty() {
        return Ok(empty(None));
    }
    Ok(QueryResult { columns, rows, rows_affected: None, duration_ms: 0, truncated, statement: stmt.text.clone(), messages: Vec::new() })
}

fn column_meta(stmt: &DuckStatement<'_>) -> Vec<ColumnMeta> {
    (0..stmt.column_count())
        .map(|i| ColumnMeta {
            name: stmt.column_name(i).map(|n| n.to_string()).unwrap_or_default(),
            data_type: type_name(&stmt.column_type(i)),
        })
        .collect()
}

fn row_values(row: &::duckdb::Row<'_>, n: usize, cells: &mut Cells) -> Result<Vec<Value>, AppError> {
    (0..n).map(|i| row.get::<_, Dv>(i).map(|v| to_json(v, cells)).map_err(duckdb_error)).collect()
}

/// Lee `limit` filas a partir de `offset`. Devuelve (columnas, filas, hay_más).
pub fn read_rows(
    prepared: &mut DuckStatement<'_>,
    params: impl Params,
    limit: u64,
    offset: u64,
) -> Result<(Vec<ColumnMeta>, Vec<Vec<Value>>, bool), AppError> {
    let mut rows_iter = prepared.query(params).map_err(duckdb_error)?;
    let columns = rows_iter.as_ref().map(column_meta).unwrap_or_default();
    let n = columns.len();
    let mut cells = Cells::shown();
    let (mut rows, mut seen, mut truncated) = (Vec::new(), 0u64, false);
    while let Some(row) = rows_iter.next().map_err(duckdb_error)? {
        seen += 1;
        if seen <= offset {
            continue;
        }
        if rows.len() as u64 == limit {
            truncated = true;
            break;
        }
        rows.push(row_values(row, n, &mut cells)?);
    }
    Ok((columns, rows, truncated))
}

/// Lo que el hilo de DuckDB manda al exportar.
pub enum Streamed {
    Columns(Vec<ColumnMeta>),
    Rows(Vec<Vec<Value>>),
}

/// Lee todas las filas de UNA consulta de lectura y las manda por lotes. La transacción propia se deshace al
/// final pase lo que pase (si ya había una abierta en el editor, no se toca: la protección es la subconsulta).
pub fn stream(c: &Connection, sql: &str, out: &tokio::sync::mpsc::Sender<Streamed>, cells: Cells) -> Result<u64, AppError> {
    let wrapped = read_only_query(sql)?;
    let own_tx = c.execute_batch("BEGIN TRANSACTION").is_ok();
    let result = stream_rows(c, &wrapped, out, cells);
    if own_tx {
        let _ = c.execute_batch("ROLLBACK");
    }
    result
}

fn stream_rows(c: &Connection, sql: &str, out: &tokio::sync::mpsc::Sender<Streamed>, mut cells: Cells) -> Result<u64, AppError> {
    let mut prepared = prepare_one(c, sql)?;
    let mut rows = prepared.query([]).map_err(duckdb_error)?;
    let columns = rows.as_ref().map(column_meta).unwrap_or_default();
    if columns.is_empty() {
        return Err(AppError::no_rows_to_stream());
    }
    let n = columns.len();
    let closed = AppError::cancelled;
    out.blocking_send(Streamed::Columns(columns)).map_err(|_| closed())?;
    let (mut batch, mut total) = (Vec::with_capacity(STREAM_BATCH), 0u64);
    while let Some(row) = rows.next().map_err(duckdb_error)? {
        batch.push(row_values(row, n, &mut cells)?);
        if batch.len() == STREAM_BATCH {
            total += batch.len() as u64;
            out.blocking_send(Streamed::Rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))).map_err(|_| closed())?;
        }
    }
    total += batch.len() as u64;
    if !batch.is_empty() {
        out.blocking_send(Streamed::Rows(batch)).map_err(|_| closed())?;
    }
    Ok(total)
}
