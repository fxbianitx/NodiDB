//! Ejecución del editor SQL en SQL Server: lote a lote (separados por `GO`), con límite de filas y
//! errores ubicados en línea y columna del script.
//!
//! Sin cursores en el protocolo: se leen las filas necesarias y las de más se descartan. Si siguen llegando
//! muchas (una tabla enorme), se pide al servidor que pare (`Attention`).

use std::time::{Duration, Instant};

use futures_util::TryStreamExt;
use tiberius::error::Error;
use tiberius::QueryItem;
use tokio_util::sync::CancellationToken;
use tracing::instrument::WithSubscriber;

use super::errors::{ms_error, SYNTAX_ERRORS};
use super::guard::blocked;
use super::script::{batches, char_position, counts_only, near};
use super::messages::Mailbox;
use super::values::{columns_meta, inexact_money, row_values};
use super::Client;
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, RunQueryRequest};
use crate::modules::query::split::{line_and_column, Statement};
use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, RowSink, STREAM_BATCH};
use crate::modules::shared::i18n::{t, tr};

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;

/// Filas de más que se leen y descartan antes de pedir al servidor que pare, y tiempo máximo para ello.
/// Pararlo cuando ya ha terminado de enviar no funciona bien (el aviso de parada llega tarde), así que los
/// resultados medianos se terminan de leer.
const DRAIN_ROWS: u64 = 50_000;
const DRAIN_TIME: Duration = Duration::from_millis(400);

pub struct Ctx<'a> {
    pub engine: &'a str,
    pub read_only: bool,
    /// Para abrir otra conexión si la parada deja esta inservible.
    pub cfg: &'a ConnectConfig,
    pub database: &'a str,
}

pub async fn run_script(c: &mut Client, req: &RunQueryRequest, ctx: &Ctx<'_>) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let list = batches(&req.sql);
    if ctx.read_only {
        if let Some(why) = list.iter().find_map(|b| blocked(&b.text)) {
            return Err(AppError::new(t!("driver.readOnlyScript", why = why)).with_code("READ_ONLY"));
        }
        // Además, todo dentro de una transacción que se deshace.
        c.begin_transaction().await.map_err(|e| ms_error(ctx.engine, e))?;
    }
    let mailbox = Mailbox::default();
    let outcome = run_batches(c, req, ctx, &list, limit, &mailbox).with_subscriber(mailbox.clone()).await;
    if ctx.read_only {
        let _ = c.rollback_transaction().await;
    }
    outcome
}

async fn run_batches(c: &mut Client, req: &RunQueryRequest, ctx: &Ctx<'_>, list: &[Statement], limit: u64, mailbox: &Mailbox) -> Result<Vec<QueryResult>, AppError> {
    let mut results: Vec<QueryResult> = Vec::new();
    for batch in list {
        let started = Instant::now();
        let mut read = Vec::new();
        let outcome = if counts_only(&batch.text) {
            execute(c, &batch.text, &mut read).await
        } else {
            query(c, &batch.text, limit, req.offset, Some((ctx.engine, mailbox)), &mut read).await
        };
        let outcome = match outcome {
            Ok(End::Unread) => stop(c, ctx).await,
            Ok(End::Done) => Ok(()),
            Err(e) => Err(e),
        };
        match outcome {
            Ok(()) => {
                let ms = started.elapsed().as_millis() as u64;
                results.extend(read.into_iter().map(|r| QueryResult { duration_ms: ms, ..r }));
                if let Some(last) = results.last_mut() {
                    last.messages.extend(notices(ctx.engine, mailbox));
                }
            }
            Err(e) => {
                let mut err = locate(ctx.engine, e, &req.sql, batch);
                err.notices = results.into_iter().chain(read).flat_map(|r| r.messages).chain(notices(ctx.engine, mailbox)).collect();
                return Err(err);
            }
        }
    }
    Ok(results)
}

/// Plan estimado del lote, sin ejecutarlo: una fila por operación, con sus filas y coste estimados.
/// Deja la conexión en modo plan (no ejecutaría nada más): quien llama la cierra.
pub async fn explain(c: &mut Client, req: &RunQueryRequest, ctx: &Ctx<'_>, batch: &Statement) -> Result<Vec<QueryResult>, AppError> {
    if ctx.read_only {
        if let Some(why) = blocked(&batch.text) {
            return Err(AppError::new(t!("driver.readOnlyScript", why = why)).with_code("READ_ONLY"));
        }
    }
    let started = Instant::now();
    let mut plan = Vec::new();
    query(c, "SET SHOWPLAN_ALL ON", 0, 0, None, &mut Vec::new()).await.map_err(|e| ms_error(ctx.engine, e))?;
    query(c, &batch.text, UNLIMITED_ROW_CAP, 0, None, &mut plan).await.map_err(|e| locate(ctx.engine, e, &req.sql, batch))?;
    let ms = started.elapsed().as_millis() as u64;
    Ok(plan.into_iter().map(|r| QueryResult { duration_ms: ms, statement: req.sql.trim().to_string(), ..r }).collect())
}

fn result(statement: &str) -> QueryResult {
    QueryResult {
        columns: Vec::new(),
        rows: Vec::new(),
        rows_affected: None,
        duration_ms: 0,
        truncated: false,
        statement: statement.to_string(),
        messages: Vec::new(),
    }
}

/// Código del aviso de importes redondeados (uno por resultado).
const ROUNDED: &str = "NODIDB_ROUNDED";

fn rounded(engine: &str, column: &str) -> DbMessage {
    let mut m = DbMessage::new(engine, Severity::Warning, tr!("driver.moneyIsRounded", column = column));
    m.code = Some(ROUNDED.into());
    m
}

fn notices(engine: &str, mailbox: &Mailbox) -> Vec<DbMessage> {
    mailbox.take().into_iter().map(|text| DbMessage::new(engine, Severity::Notice, text)).collect()
}

/// Cómo acabó la lectura de un lote. `Unread`: quedan filas en camino y hay que pedir al servidor que pare.
enum End {
    Done,
    Unread,
}

async fn execute(c: &mut Client, text: &str, out: &mut Vec<QueryResult>) -> Result<End, Error> {
    let done = c.execute(text, &[]).await?;
    out.push(QueryResult { rows_affected: Some(done.total()), ..result(text) });
    Ok(End::Done)
}

/// Un resultado en `out` por cada conjunto de filas del lote (varios SELECT, procedimientos…). Si falla, lo leído hasta
/// entonces se queda ahí: sus avisos viajan con el error.
async fn query(c: &mut Client, text: &str, limit: u64, offset: u64, listen: Option<(&str, &Mailbox)>, out: &mut Vec<QueryResult>) -> Result<End, Error> {
    let mut cells = Cells::shown();
    let mut skipped = 0u64;
    let mut drained = 0u64;
    let mut drain_started: Option<Instant> = None;
    let mut stream = c.simple_query(text).await?;
    while let Some(item) = stream.try_next().await? {
        match item {
            QueryItem::Metadata(meta) => {
                // Lo dicho hasta aquí es del resultado anterior (o de este, si es el primero).
                let said = listen.map(|(engine, mailbox)| notices(engine, mailbox)).unwrap_or_default();
                let first = match out.last_mut() {
                    Some(previous) => {
                        previous.messages.extend(said);
                        Vec::new()
                    }
                    None => said,
                };
                out.push(QueryResult { columns: columns_meta(meta.columns()), messages: first, ..result(text) });
                skipped = 0;
            }
            QueryItem::Row(row) => {
                let Some(current) = out.last_mut() else { continue };
                if skipped < offset {
                    skipped += 1;
                } else if (current.rows.len() as u64) < limit {
                    if current.messages.iter().all(|m| m.code.as_deref() != Some(ROUNDED)) {
                        current.messages.extend(inexact_money(&row).map(|column| rounded(listen.map_or("mssql", |l| l.0), &column)));
                    }
                    current.rows.push(row_values(&row, &mut cells));
                } else {
                    // Fila de más: se descarta (y el resultado queda marcado como recortado).
                    current.truncated = true;
                    drained += 1;
                    let since = *drain_started.get_or_insert_with(Instant::now);
                    if drained > DRAIN_ROWS || since.elapsed() > DRAIN_TIME {
                        return Ok(End::Unread);
                    }
                }
            }
        }
    }
    if out.is_empty() {
        out.push(result(text));
    }
    Ok(End::Done)
}

/// Pide al servidor que deje de enviar el resultado. Si ya había terminado, la conexión queda desfasada:
/// se abre otra para seguir con el script.
async fn stop(c: &mut Client, ctx: &Ctx<'_>) -> Result<(), Error> {
    if c.cancel_query().await.is_err() {
        match super::connect(ctx.cfg, ctx.database).await {
            Ok(fresh) => *c = fresh,
            Err(e) => return Err(Error::Protocol(e.message.into())),
        }
    }
    Ok(())
}

/// Todas las filas del primer conjunto, por lotes (exportar y agentes). Nunca escribe:
/// - SQL Server no tiene transacciones de solo lectura, así que antes se rechaza lo que escribe, ejecuta código o
///   cierra la transacción (`guard.rs`, como el editor en solo lectura).
/// - Además, dentro de una transacción que se deshace.
pub async fn stream(c: &mut Client, engine: &str, sql: &str, cancel: &CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    if let Some(why) = blocked(sql) {
        return Err(AppError::new(t!("driver.readOnlyExport", why = why)).with_code("READ_ONLY"));
    }
    c.begin_transaction().await.map_err(|e| ms_error(engine, e))?;
    let streamed = stream_rows(c, engine, sql, cancel, sink).await;
    if streamed.is_ok() {
        let _ = c.rollback_transaction().await;
    }
    streamed
}

async fn stream_rows(c: &mut Client, engine: &str, sql: &str, cancel: &CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    let fail = |e: Error| ms_error(engine, e);
    let mut total = 0u64;
    {
        let mut stream = c.simple_query(sql).await.map_err(fail)?;
        let mut cells = sink.cells();
        let mut started = false;
        let mut batch = Vec::with_capacity(STREAM_BATCH);
        while let Some(item) = stream.try_next().await.map_err(fail)? {
            match item {
                QueryItem::Metadata(meta) if !started => {
                    started = true;
                    sink.columns(&columns_meta(meta.columns()))?;
                }
                // Un segundo conjunto de filas no se exporta (lo que quede se descarta al soltar la conexión).
                QueryItem::Metadata(_) => break,
                QueryItem::Row(row) => {
                    batch.push(row_values(&row, &mut cells));
                    if batch.len() == STREAM_BATCH {
                        if cancel.is_cancelled() {
                            return Err(AppError::cancelled());
                        }
                        total += batch.len() as u64;
                        sink.rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))?;
                    }
                }
            }
        }
        if !started {
            return Err(AppError::no_rows_to_stream());
        }
        total += batch.len() as u64;
        if !batch.is_empty() {
            sink.rows(batch)?;
        }
    }
    Ok(total)
}

/// Error del lote → mensaje estándar, con línea (y columna, si cita un fragmento) en el script.
fn locate(engine: &str, e: Error, sql: &str, batch: &Statement) -> AppError {
    let place = match &e {
        Error::Server(t) => {
            let fragment = if SYNTAX_ERRORS.contains(&t.code()) { near(t.message()) } else { None };
            Some((char_position(&batch.text, t.line(), fragment), fragment.is_some()))
        }
        _ => None,
    };
    let mut err = ms_error(engine, e);
    if let Some((position, exact)) = place {
        let (line, column) = line_and_column(sql, batch, position);
        err.line = Some(line);
        err.position = exact.then_some(column);
    }
    err
}
