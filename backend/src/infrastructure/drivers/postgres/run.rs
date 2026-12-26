//! Ejecución del editor SQL: sentencia a sentencia, con límite de filas leído por cursor (portal) para no
//! traer tablas enteras, y errores ubicados en línea y columna del script.

use std::time::Instant;

use futures_util::TryStreamExt;
use serde_json::Value;
use tokio_postgres::error::{ErrorPosition, SqlState};
use tokio_postgres::types::{Kind, Type};
use tokio_postgres::{Client, RowStream, SimpleQueryMessage, Statement as Prepared};
use tokio_util::sync::CancellationToken;

use super::errors::pg_error;
use super::notices::{take, Mailbox};
use super::values::{columns_meta, row_values};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, RunQueryRequest};
use crate::modules::query::split::{first_keyword, line_and_column, split_statements, Statement};
use crate::modules::query::transactions;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{RowSink, STREAM_BATCH};

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;
/// Filas por viaje al saltar el `offset` de «Cargar más».
const SKIP_CHUNK: i32 = 5_000;
const NO_PARAMS: [&str; 0] = [];

pub async fn set_timeout(client: &Client, seconds: u64) -> Result<(), AppError> {
    client.batch_execute(&format!("SET statement_timeout = {}", seconds * 1000)).await.map_err(pg_error)
}

/// `mailbox`: avisos del servidor de esta conexión; se asignan a la sentencia que los produjo.
///
/// `read_only`: cada sentencia, también un `SET` o un `COMMIT` del usuario, corre dentro de su propia
/// transacción de solo lectura. Así el candado no se quita desde el SQL: `BEGIN READ WRITE`,
/// `SET default_transaction_read_only = off` o `set_config(…)` no alcanzan a la sentencia siguiente.
pub async fn run_statements(
    client: &mut Client,
    req: &RunQueryRequest,
    default_timeout: u64,
    mailbox: Option<Mailbox>,
    read_only: bool,
    cockroach: bool,
) -> Result<Vec<QueryResult>, AppError> {
    set_timeout(client, req.timeout_sec.unwrap_or(default_timeout)).await?;
    take(&mailbox);
    let outcome = run_script(client, req, &mailbox, read_only, cockroach).await;
    if !transactions::may_open(&req.sql) || !in_transaction(client, cockroach).await {
        return outcome;
    }
    client.batch_execute("ROLLBACK").await.map_err(pg_error)?;
    transactions::rolled_back(outcome, "postgres", &req.sql)
}

/// ¿Hay una transacción abierta, sana o abortada? CockroachDB lo dice; PostgreSQL no, pero fuera de una rechaza
/// `SAVEPOINT` (25P01). Dentro de una abortada todo falla con 25P02.
async fn in_transaction(client: &Client, cockroach: bool) -> bool {
    let aborted = |e: &tokio_postgres::Error| e.code() == Some(&SqlState::IN_FAILED_SQL_TRANSACTION);
    if cockroach {
        return match client.simple_query("SHOW transaction_status").await {
            Ok(rows) => rows.iter().any(|m| matches!(m, SimpleQueryMessage::Row(r) if r.get(0) != Some("NoTxn"))),
            Err(e) => aborted(&e),
        };
    }
    match client.batch_execute("SAVEPOINT nodidb_check").await {
        Ok(()) => client.batch_execute("RELEASE SAVEPOINT nodidb_check").await.is_ok(),
        Err(e) => aborted(&e),
    }
}

async fn run_script(
    client: &mut Client,
    req: &RunQueryRequest,
    mailbox: &Option<Mailbox>,
    read_only: bool,
    cockroach: bool,
) -> Result<Vec<QueryResult>, AppError> {
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results = Vec::new();
    // Desde la primera sentencia que puede abrir una transacción, se mira antes de cada una si sigue abierta.
    let mut watch = false;
    for stmt in split_statements(&req.sql) {
        let started = Instant::now();
        let in_user_tx = watch && !read_only && in_transaction(client, cockroach).await;
        watch |= transactions::may_open(&stmt.text);
        let result = match run_one(client, &stmt, limit, req.offset, read_only, in_user_tx).await {
            Ok(r) => r,
            Err(e) => {
                let mut err = locate(e, &req.sql, &stmt);
                // Los resultados previos se descartan: sus avisos viajan con el error.
                err.notices = results.into_iter().flat_map(|r: QueryResult| r.messages).chain(take(mailbox)).collect();
                return Err(err);
            }
        };
        results.push(QueryResult { duration_ms: started.elapsed().as_millis() as u64, messages: take(mailbox), ..result });
    }
    Ok(results)
}

async fn run_one(
    client: &mut Client,
    stmt: &Statement,
    limit: u64,
    offset: u64,
    read_only: bool,
    in_user_tx: bool,
) -> Result<QueryResult, tokio_postgres::Error> {
    if read_only {
        // CockroachDB (`autocommit_before_ddl`, activo por defecto) cierra la transacción READ ONLY antes de un DDL
        // y lo ejecuta fuera: con esto la transacción implícita del DDL también es de solo lectura. Se vuelve a
        // poner antes de cada sentencia, así lo que quite la anterior no cuenta. En PostgreSQL no cambia nada.
        client.batch_execute("SET default_transaction_read_only = on").await?;
    }
    let prepared = client.prepare(&stmt.text).await?;
    let base = QueryResult {
        columns: columns_meta(prepared.columns()),
        rows: Vec::new(),
        rows_affected: None,
        duration_ms: 0,
        truncated: false,
        statement: stmt.text.clone(),
        messages: Vec::new(),
    };
    if prepared.columns().is_empty() {
        let affected = if read_only {
            let tx = client.build_transaction().read_only(true).start().await?;
            let affected = tx.execute(&prepared, &[]).await?;
            tx.commit().await?;
            affected
        } else {
            client.execute(&prepared, &[]).await?
        };
        return Ok(QueryResult { rows_affected: Some(affected), ..base });
    }
    let (prepared, text) = readable(client, prepared, &stmt.text).await?;
    if in_user_tx {
        // Abrir y confirmar aquí otra transacción confirmaría la del usuario.
        let (rows, truncated) = read_in_user_tx(client, &prepared, &text, limit, offset).await?;
        return Ok(QueryResult { rows, truncated, ..base });
    }
    // Cursor dentro de una transacción: se piden solo las filas necesarias (+1 para saber si hay más).
    let tx = client.build_transaction().read_only(read_only).start().await?;
    let portal = tx.bind(&prepared, &[]).await?;
    let mut skipped = 0u64;
    while skipped < offset {
        let chunk = (offset - skipped).min(SKIP_CHUNK as u64) as i32;
        let got = tx.query_portal(&portal, chunk).await?.len() as u64;
        skipped += got;
        if got < chunk as u64 {
            break;
        }
    }
    let fetched = tx.query_portal_raw(&portal, (limit + 1).min(i32::MAX as u64) as i32).await?;
    let (rows, truncated) = collect(fetched, limit).await?;
    tx.commit().await?;
    Ok(QueryResult { rows, truncated, ..base })
}

/// Lee fila a fila (los datos crudos se sueltan enseguida) hasta `limit`. Devuelve (filas, hay_más).
async fn collect(rows: RowStream, limit: u64) -> Result<(Vec<Vec<Value>>, bool), tokio_postgres::Error> {
    let mut cells = Cells::shown();
    let (mut out, mut truncated) = (Vec::new(), false);
    tokio::pin!(rows);
    while let Some(row) = rows.try_next().await? {
        if out.len() as u64 == limit {
            truncated = true;
        } else {
            out.push(row_values(&row, &mut cells));
        }
    }
    Ok((out, truncated))
}

/// Filas de una sentencia dentro de la transacción que abrió el usuario, sin tocarla. Con un cursor de SQL si es una
/// consulta (así no se trae la tabla entera); si no (`INSERT … RETURNING`, `SHOW`…), se lee todo.
async fn read_in_user_tx(client: &Client, prepared: &Prepared, sql: &str, limit: u64, offset: u64) -> Result<(Vec<Vec<Value>>, bool), tokio_postgres::Error> {
    if is_query(sql) {
        client.batch_execute(&format!("DECLARE nodidb_cursor NO SCROLL CURSOR FOR {sql}")).await?;
        if offset > 0 {
            client.batch_execute(&format!("MOVE FORWARD {offset} FROM nodidb_cursor")).await?;
        }
        let fetched = client.query_raw(&format!("FETCH FORWARD {} FROM nodidb_cursor", limit + 1), NO_PARAMS).await?;
        let page = collect(fetched, limit).await?;
        client.batch_execute("CLOSE nodidb_cursor").await?;
        Ok(page)
    } else {
        collect(client.query_raw(prepared, NO_PARAMS).await?, limit).await
    }
}

/// Tipos que el servidor no sabe dar en binario, que es como se leen los resultados: `no binary output function available`.
const TEXT_ONLY: [&str; 11] =
    ["aclitem", "gtsvector", "ean13", "isbn", "isbn13", "ismn", "ismn13", "issn", "issn13", "upc", "query_int"];

/// La misma consulta, con las columnas de esos tipos (los permisos de `pg_class`, por ejemplo) convertidas a texto.
pub async fn readable(client: &Client, prepared: Prepared, sql: &str) -> Result<(Prepared, String), tokio_postgres::Error> {
    let text_only = |ty: &Type| match ty.kind() {
        Kind::Array(elem) => TEXT_ONLY.contains(&elem.name()),
        _ => TEXT_ONLY.contains(&ty.name()),
    };
    if !prepared.columns().iter().any(|c| text_only(c.type_())) || !is_query(sql) {
        return Ok((prepared, sql.to_string()));
    }
    // Sin el «;» del final ni lo que lleve detrás, que dentro de otra consulta no valen.
    let statements = split_statements(sql);
    let sql = statements.first().map_or(sql, |s| s.text.as_str());
    // Nombres propios: los de la consulta pueden repetirse.
    let names: Vec<String> = (0..prepared.columns().len()).map(|i| format!("c{i}")).collect();
    let list: Vec<String> =
        prepared.columns().iter().zip(&names).map(|(c, n)| if text_only(c.type_()) { format!("{n}::text") } else { n.clone() }).collect();
    let wrapped = format!("SELECT {} FROM (\n{sql}\n) AS q({})", list.join(", "), names.join(", "));
    Ok((client.prepare(&wrapped).await?, wrapped))
}

/// ¿Admite `DECLARE CURSOR`? Un error dentro de la transacción la abortaría: ante la duda, no.
fn is_query(sql: &str) -> bool {
    let writes = |w: &str| ["insert", "update", "delete", "merge"].iter().any(|x| w.eq_ignore_ascii_case(x));
    match first_keyword(sql).as_str() {
        "SELECT" | "VALUES" | "TABLE" => true,
        "WITH" => !sql.split(|c: char| !c.is_ascii_alphanumeric() && c != '_').any(writes),
        _ => false,
    }
}

/// Pasa la posición del error (carácter dentro de la sentencia) a línea y columna del script.
fn locate(e: tokio_postgres::Error, sql: &str, stmt: &Statement) -> AppError {
    let position = e.as_db_error().and_then(|db| match db.position() {
        Some(ErrorPosition::Original(p)) => Some(*p as usize),
        _ => None,
    });
    let mut err = pg_error(e);
    let (line, column) = match position {
        Some(p) => line_and_column(sql, stmt, p),
        None => line_and_column(sql, stmt, 1),
    };
    err.line = Some(line);
    err.position = position.map(|_| column);
    err
}

/// Todas las filas de una sentencia, por lotes y con un cursor (no se carga el resultado entero en memoria).
pub async fn stream(client: &mut Client, sql: &str, cancel: &CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
    // Exportar puede tardar: sin tiempo máximo (se cancela a mano).
    set_timeout(client, 0).await?;
    let prepared = client.prepare(sql).await.map_err(pg_error)?;
    if prepared.columns().is_empty() {
        return Err(AppError::no_rows_to_stream());
    }
    sink.columns(&columns_meta(prepared.columns()))?;
    let (prepared, _) = readable(client, prepared, sql).await.map_err(pg_error)?;
    // Exportar vuelve a ejecutar la sentencia: en solo lectura, para no repetir escrituras (INSERT … RETURNING).
    let tx = client.build_transaction().read_only(true).start().await.map_err(pg_error)?;
    let portal = tx.bind(&prepared, &[]).await.map_err(pg_error)?;
    let mut cells = sink.cells();
    let mut total = 0u64;
    loop {
        if cancel.is_cancelled() {
            return Err(AppError::cancelled());
        }
        let rows = tx.query_portal(&portal, STREAM_BATCH as i32).await.map_err(pg_error)?;
        let n = rows.len();
        total += n as u64;
        if n > 0 {
            sink.rows(rows.iter().map(|r| row_values(r, &mut cells)).collect())?;
        }
        if n < STREAM_BATCH {
            break;
        }
    }
    tx.commit().await.map_err(pg_error)?;
    Ok(total)
}
