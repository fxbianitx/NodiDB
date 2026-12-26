//! Editor SQL y exportación sobre Firebird. Cada sentencia va en su propia transacción: de solo lectura si la
//! conexión lo es (se deshace siempre) o de lectura y escritura (se confirma si no hay error). Exportar y el visor
//! de tabla usan siempre una transacción de solo lectura y pasan por `guard`.

use std::time::Instant;

use rsfbclient::prelude::*;
use rsfbclient::{Connection, Row, RustFbClient, SqlType, Statement, StmtType, Transaction};
use serde_json::Value;

use super::errors::fb_error;
use super::guard;
use super::split::split;
use super::values::{result_type, to_json};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryResult, RunQueryRequest};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::STREAM_BATCH;

pub type Conn = Connection<RustFbClient>;
pub type Tx<'c> = Transaction<'c, RustFbClient>;
pub type Stmt<'c, 't> = Statement<'c, 't, RustFbClient>;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

/// Read committed sin esperar bloqueos; `read_only` lo impone el servidor (ni el SQL ni un COMMIT lo quitan).
pub fn tx_conf(read_only: bool) -> TransactionConfiguration {
    let mut b = transaction_builder();
    b.with_read_commited(TrRecordVersion::RecordVersion).no_wait();
    if read_only {
        b.read_only();
    } else {
        b.read_write();
    }
    b.build()
}

/// Ejecuta `f` en una transacción nueva. Con solo lectura revisa antes el texto y al final deshace.
pub fn in_tx<T>(c: &mut Conn, read_only: bool, sql: &str, f: impl FnOnce(&mut Tx<'_>) -> Result<T, AppError>) -> Result<T, AppError> {
    if read_only {
        guard::check_text(sql)?;
    }
    let mut tr = Transaction::new(c, tx_conf(read_only)).map_err(fb_error)?;
    let result = f(&mut tr);
    let end = if result.is_ok() && !read_only { tr.commit() } else { tr.rollback() };
    let value = result?;
    end.map_err(fb_error)?;
    Ok(value)
}

/// Prepara UNA sentencia (el servidor rechaza varias) y comprueba su tipo.
pub fn prepare_checked<'c, 't>(tr: &'t mut Tx<'c>, sql: &str, read_only: bool) -> Result<Stmt<'c, 't>, AppError> {
    let st = tr.prepare(sql, false).map_err(fb_error)?;
    guard::check_type(st.statement_type(), read_only)?;
    Ok(st)
}

pub fn columns(st: &mut Stmt<'_, '_>) -> Result<Vec<ColumnMeta>, AppError> {
    let desc = st.describe().map_err(fb_error)?;
    Ok(desc.columns.iter().map(|c| ColumnMeta { name: c.name.clone(), data_type: result_type(c) }).collect())
}

fn row_values(row: Row, cells: &mut Cells) -> Vec<Value> {
    row.cols.into_iter().map(|c| to_json(c, cells)).collect()
}

/// (columnas, filas, hay_más).
pub type Page = (Vec<ColumnMeta>, Vec<Vec<Value>>, bool);

/// Lee `limit` filas a partir de `offset`.
pub fn read_rows(st: &mut Stmt<'_, '_>, params: Vec<SqlType>, limit: u64, offset: u64) -> Result<Page, AppError> {
    let cols = columns(st)?;
    let mut fetch = st.query::<Row, _>(params).map_err(fb_error)?;
    let mut cells = Cells::shown();
    let (mut rows, mut seen, mut truncated) = (Vec::new(), 0u64, false);
    while let Some(row) = fetch.fetch().map_err(fb_error)? {
        seen += 1;
        if seen <= offset {
            continue;
        }
        if rows.len() as u64 == limit {
            truncated = true;
            break;
        }
        rows.push(row_values(row, &mut cells));
    }
    Ok((cols, rows, truncated))
}

pub fn run_statements(c: &mut Conn, req: &RunQueryRequest, read_only: bool) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results = Vec::new();
    for stmt in split(&req.sql) {
        let started = Instant::now();
        let mut result = run_one(c, &stmt.text, read_only, limit, req.offset)?;
        result.duration_ms = started.elapsed().as_millis() as u64;
        results.push(result);
    }
    Ok(results)
}

fn run_one(c: &mut Conn, sql: &str, read_only: bool, limit: u64, offset: u64) -> Result<QueryResult, AppError> {
    let result = |columns, rows, rows_affected, truncated| QueryResult {
        columns,
        rows,
        rows_affected,
        duration_ms: 0,
        truncated,
        statement: sql.to_string(),
        messages: Vec::new(),
    };
    in_tx(c, read_only, sql, |tr| {
        let mut st = prepare_checked(tr, sql, read_only)?;
        match st.statement_type() {
            StmtType::Select | StmtType::SelectForUpd => {
                let (cols, rows, truncated) = read_rows(&mut st, Vec::new(), limit, offset)?;
                Ok(result(cols, rows, None, truncated))
            }
            // EXECUTE PROCEDURE con parámetros de salida: una fila con sus valores.
            StmtType::ExecProcedure => {
                let cols = columns(&mut st)?;
                if cols.is_empty() {
                    st.execute(()).map_err(fb_error)?;
                    return Ok(result(Vec::new(), Vec::new(), None, false));
                }
                drop(st);
                let row: Row = tr.execute_returnable(sql, ()).map_err(fb_error)?;
                Ok(result(cols, vec![row_values(row, &mut Cells::shown())], None, false))
            }
            ty => {
                let n = st.execute(()).map_err(fb_error)? as u64;
                let dml = matches!(ty, StmtType::Insert | StmtType::Update | StmtType::Delete);
                Ok(result(Vec::new(), Vec::new(), dml.then_some(n), false))
            }
        }
    })
}

/// Lo que el hilo de Firebird manda al exportar.
pub enum Streamed {
    Columns(Vec<ColumnMeta>),
    Rows(Vec<Vec<Value>>),
}

/// Lee todas las filas de UNA consulta de lectura (envuelta en una subconsulta, en transacción de solo lectura)
/// y las manda por lotes.
pub fn stream(c: &mut Conn, sql: &str, out: &tokio::sync::mpsc::Sender<Streamed>, mut cells: Cells) -> Result<u64, AppError> {
    let wrapped = guard::read_only_query(sql)?;
    in_tx(c, true, &wrapped, |tr| {
        let mut st = prepare_checked(tr, &wrapped, true)?;
        let cols = columns(&mut st)?;
        if cols.is_empty() {
            return Err(AppError::no_rows_to_stream());
        }
        let closed = AppError::cancelled;
        out.blocking_send(Streamed::Columns(cols)).map_err(|_| closed())?;
        let mut fetch = st.query::<Row, _>(()).map_err(fb_error)?;
        let (mut batch, mut total) = (Vec::with_capacity(STREAM_BATCH), 0u64);
        while let Some(row) = fetch.fetch().map_err(fb_error)? {
            batch.push(row_values(row, &mut cells));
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
    })
}
