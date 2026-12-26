//! Editor SQL sobre SQLite: sentencia a sentencia, leyendo solo las filas pedidas (+1 para saber si hay más).

use std::time::Instant;

use rusqlite::{Connection, Statement as SqlStatement};
use serde_json::Value;

use super::errors::sqlite_error;
use super::values::{to_json, value_type};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, RunQueryRequest};
use crate::modules::query::split::{line_and_column, split_statements, Statement};
use crate::modules::query::transactions;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::STREAM_BATCH;
use crate::modules::shared::i18n::t;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

/// La conexión de consultas es una sola para toda la sesión: una transacción que quedara abierta se tragaría los
/// cambios siguientes y bloquearía el archivo a los demás (también en solo lectura).
pub fn run_statements(c: &Connection, req: &RunQueryRequest) -> Result<Vec<QueryResult>, AppError> {
    let outcome = run_script(c, req);
    if c.is_autocommit() {
        return outcome;
    }
    c.execute_batch("ROLLBACK").map_err(sqlite_error)?;
    transactions::rolled_back(outcome, "sqlite", &req.sql)
}

fn run_script(c: &Connection, req: &RunQueryRequest) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results = Vec::new();
    for stmt in split_statements(&req.sql) {
        let started = Instant::now();
        let mut result = run_one(c, &stmt, limit, req.offset).map_err(|e| {
            // `position` trae el desplazamiento en bytes del token culpable (si SQLite lo sabe).
            let char_pos = e.position.and_then(|b| stmt.text.get(..b as usize)).map(|s| s.chars().count() + 1);
            let (line, column) = line_and_column(&req.sql, &stmt, char_pos.unwrap_or(1));
            AppError { line: Some(line), position: char_pos.map(|_| column), ..e }
        })?;
        result.duration_ms = started.elapsed().as_millis() as u64;
        results.push(result);
    }
    Ok(results)
}

fn run_one(c: &Connection, stmt: &Statement, limit: u64, offset: u64) -> Result<QueryResult, AppError> {
    let mut prepared = c.prepare(&stmt.text).map_err(sqlite_error)?;
    if prepared.column_count() == 0 {
        prepared.execute([]).map_err(sqlite_error)?;
        return Ok(QueryResult {
            columns: Vec::new(),
            rows: Vec::new(),
            rows_affected: Some(c.changes() as u64),
            duration_ms: 0,
            truncated: false,
            statement: stmt.text.clone(),
            messages: Vec::new(),
        });
    }
    let (columns, rows, truncated) = read_rows(&mut prepared, &[], limit, offset)?;
    Ok(QueryResult { columns, rows, rows_affected: None, duration_ms: 0, truncated, statement: stmt.text.clone(), messages: Vec::new() })
}

/// Lee `limit` filas a partir de `offset`. Devuelve (columnas, filas, hay_más).
pub fn read_rows(
    prepared: &mut SqlStatement<'_>,
    params: &[&dyn rusqlite::ToSql],
    limit: u64,
    offset: u64,
) -> Result<(Vec<ColumnMeta>, Vec<Vec<Value>>, bool), AppError> {
    let mut columns: Vec<ColumnMeta> = prepared
        .columns()
        .map(|col| ColumnMeta { name: col.name().to_string(), data_type: col.decl_type().unwrap_or("").to_lowercase() })
        .collect();
    let n = columns.len();
    let mut rows_iter = prepared.query(params).map_err(sqlite_error)?;
    let mut cells = Cells::shown();
    let mut rows = Vec::new();
    let mut seen = 0u64;
    let mut truncated = false;
    while let Some(row) = rows_iter.next().map_err(sqlite_error)? {
        seen += 1;
        if seen <= offset {
            continue;
        }
        if rows.len() as u64 == limit {
            truncated = true;
            break;
        }
        let mut values = Vec::with_capacity(n);
        for (i, col) in columns.iter_mut().enumerate() {
            let v = row.get_ref(i).map_err(sqlite_error)?;
            if col.data_type.is_empty() {
                col.data_type = value_type(&v).to_string();
            }
            values.push(to_json(v, &mut cells));
        }
        rows.push(values);
    }
    Ok((columns, rows, truncated))
}

/// Lo que el hilo de SQLite manda al exportar.
pub enum Streamed {
    Columns(Vec<ColumnMeta>),
    Rows(Vec<Vec<Value>>),
}

/// Lee todas las filas de una sentencia y las manda por lotes. Si el receptor se cierra (el destino falló), para.
pub fn stream(c: &Connection, sql: &str, out: &tokio::sync::mpsc::Sender<Streamed>, mut cells: Cells) -> Result<u64, AppError> {
    let mut prepared = c.prepare(sql).map_err(sqlite_error)?;
    if prepared.column_count() == 0 {
        return Err(AppError::no_rows_to_stream());
    }
    // Exportar vuelve a ejecutar la sentencia: solo si no escribe (INSERT … RETURNING no se repite).
    if !prepared.readonly() {
        return Err(AppError::new(t!("driver.onlyReadQueriesCanBeExported")).with_code("VALIDATION"));
    }
    let mut columns: Vec<ColumnMeta> = prepared
        .columns()
        .map(|col| ColumnMeta { name: col.name().to_string(), data_type: col.decl_type().unwrap_or("").to_lowercase() })
        .collect();
    let n = columns.len();
    let mut rows = prepared.query([]).map_err(sqlite_error)?;
    let mut batch = Vec::with_capacity(STREAM_BATCH);
    let mut total = 0u64;
    let mut sent_columns = false;
    let closed = || AppError::cancelled();
    while let Some(row) = rows.next().map_err(sqlite_error)? {
        let mut values = Vec::with_capacity(n);
        for (i, col) in columns.iter_mut().enumerate() {
            let v = row.get_ref(i).map_err(sqlite_error)?;
            // Sin tipo declarado (expresiones): el de la primera fila.
            if !sent_columns && col.data_type.is_empty() {
                col.data_type = value_type(&v).to_string();
            }
            values.push(to_json(v, &mut cells));
        }
        if !sent_columns {
            out.blocking_send(Streamed::Columns(columns.clone())).map_err(|_| closed())?;
            sent_columns = true;
        }
        batch.push(values);
        if batch.len() == STREAM_BATCH {
            total += batch.len() as u64;
            out.blocking_send(Streamed::Rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))).map_err(|_| closed())?;
        }
    }
    if !sent_columns {
        out.blocking_send(Streamed::Columns(columns)).map_err(|_| closed())?;
    }
    total += batch.len() as u64;
    if !batch.is_empty() {
        out.blocking_send(Streamed::Rows(batch)).map_err(|_| closed())?;
    }
    Ok(total)
}
