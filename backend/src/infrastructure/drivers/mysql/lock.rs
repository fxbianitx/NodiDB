//! Candado de solo lectura que el propio SQL no puede quitar.
//!
//! MySQL acepta varias sentencias en un mismo envío, y `COMMIT`, el DDL o `SET SESSION TRANSACTION READ WRITE`
//! cierran o quitan una transacción de solo lectura. Por eso:
//! - El servidor **prepara** la sentencia antes de ejecutarla: si hay varias, falla (error de sintaxis) y no
//!   se ejecuta ninguna. No depende de que nuestro separador de sentencias entienda igual que el servidor
//!   los comentarios (`--x` no es comentario en MySQL) o los comentarios ejecutables (`/*! … */`).
//! - Exportar y los agentes usan la sentencia preparada, solo si devuelve filas, dentro de una transacción de
//!   solo lectura. Las que no devuelven filas (DDL, `COMMIT`, `SET`…) no llegan a ejecutarse.
//! - En una conexión de solo lectura, el editor vuelve a poner el candado (de sesión y de transacción) antes de
//!   cada sentencia: lo que una sentencia quite no alcanza a la siguiente.
//! - TiDB no tiene candado de sesión y su transacción de solo lectura deja pasar el DDL (lo autocompromete) y
//!   `INTO OUTFILE`. Allí, en solo lectura, cada sentencia tiene que poder prepararse y devolver filas (lo que
//!   descarta DDL, DML, `SET` e `INTO OUTFILE`) y corre en la transacción de `Flavor::read_only_tx`.

use std::sync::Arc;

use mysql_async::prelude::Queryable;
use mysql_async::{Column, Conn, Error, ServerError, Statement};
use tokio_util::sync::CancellationToken;

use super::config::Flavor;
use super::errors::{is_interrupted, my_error};
use super::run::{set_timeout, Ctx};
use super::values::{columns_meta, row_values};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{RowSink, STREAM_BATCH};
use crate::modules::shared::i18n::{t, tr};

const SYNTAX_ERROR: u16 = 1064;
/// «This command is not supported in the prepared statement protocol yet».
const UNSUPPORTED_PS: u16 = 1295;

/// Antes de cada sentencia del editor en una conexión de solo lectura: comprueba que es una sola y pone el
/// candado. Después hay que llamar a [`end`].
pub async fn begin(conn: &mut Conn, flavor: Flavor, text: &str) -> Result<(), Error> {
    if flavor == Flavor::TiDb {
        returns_rows(conn, text).await?;
    } else {
        single(conn, text).await?;
        conn.query_drop("SET SESSION TRANSACTION READ ONLY").await?;
    }
    conn.query_drop(flavor.read_only_tx()).await
}

/// TiDB en solo lectura: la sentencia se prepara (una sola) y devuelve filas. Si no, se rechaza como lo haría
/// MySQL en una transacción de solo lectura (1792).
async fn returns_rows(conn: &mut Conn, text: &str) -> Result<(), Error> {
    let rejected = || {
        Error::Server(ServerError {
            code: 1792,
            state: "25006".into(),
            message: tr!("driver.theConnectionIsReadOnlyOn").into(),
        })
    };
    match conn.prep(text).await {
        Ok(stmt) => {
            let rows = stmt.num_columns() > 0;
            conn.close(stmt).await?;
            if rows { Ok(()) } else { Err(rejected()) }
        }
        Err(Error::Server(ServerError { code: UNSUPPORTED_PS, .. })) => Err(rejected()),
        Err(e) => Err(e),
    }
}

pub async fn end(conn: &mut Conn, ok: bool) {
    let _ = conn.query_drop(if ok { "COMMIT" } else { "ROLLBACK" }).await;
}

/// Una sola sentencia, según el servidor. Si la prepara (o la entiende pero no la admite preparada), es una;
/// varias juntas dan error de sintaxis. Otros errores (tabla inexistente…) los dará la propia ejecución.
async fn single(conn: &mut Conn, text: &str) -> Result<(), Error> {
    match conn.prep(text).await {
        Ok(stmt) => conn.close(stmt).await,
        Err(e @ Error::Server(ServerError { code: SYNTAX_ERROR, .. })) => Err(e),
        Err(Error::Server(_)) => Ok(()),
        Err(e) => Err(e),
    }
}

/// Todas las filas de una sentencia, por lotes: el protocolo las va leyendo del socket, sin cargarlas todas.
/// Nunca escribe: una sola sentencia, que devuelva filas, en una transacción de solo lectura.
pub async fn stream(conn: &mut Conn, ctx: &Ctx<'_>, sql: &str, cancel: &CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    // Exportar puede tardar: sin tiempo máximo (se cancela a mano).
    set_timeout(conn, ctx.flavor, 0).await;
    let fail = |e: Error| if is_interrupted(&e) { AppError::cancelled() } else { my_error(ctx.engine, e) };
    let stmt = conn.prep(sql).await.map_err(|e| match e {
        Error::Server(ServerError { code: UNSUPPORTED_PS, .. }) => AppError::new(
            t!("driver.thisStatementCantBeVerifiedAs"),
        )
        .with_code("VALIDATION"),
        other => fail(other),
    })?;
    if stmt.num_columns() == 0 {
        let _ = conn.close(stmt).await;
        return Err(AppError::no_rows_to_stream());
    }
    conn.query_drop(ctx.flavor.read_only_tx()).await.map_err(fail)?;
    let streamed = stream_rows(conn, &stmt, cancel, sink, &fail).await;
    end(conn, streamed.is_ok()).await;
    let _ = conn.close(stmt).await;
    streamed
}

async fn stream_rows(
    conn: &mut Conn,
    stmt: &Statement,
    cancel: &CancellationToken,
    sink: &mut dyn RowSink,
    fail: &(dyn Fn(Error) -> AppError + Sync),
) -> Result<u64, AppError> {
    let mut result = conn.exec_iter(stmt, ()).await.map_err(fail)?;
    let columns: Arc<[Column]> = result.columns().unwrap_or_else(|| Arc::from(Vec::new()));
    sink.columns(&columns_meta(&columns))?;
    let mut cells = sink.cells();
    let mut batch = Vec::with_capacity(STREAM_BATCH);
    let mut total = 0u64;
    while let Some(row) = result.next().await.map_err(fail)? {
        batch.push(row_values(&row, &mut cells));
        if batch.len() == STREAM_BATCH {
            if cancel.is_cancelled() {
                return Err(AppError::cancelled());
            }
            total += batch.len() as u64;
            sink.rows(std::mem::replace(&mut batch, Vec::with_capacity(STREAM_BATCH)))?;
        }
    }
    total += batch.len() as u64;
    if !batch.is_empty() {
        sink.rows(batch)?;
    }
    result.drop_result().await.map_err(fail)?;
    Ok(total)
}
