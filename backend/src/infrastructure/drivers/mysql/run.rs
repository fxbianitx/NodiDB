//! Ejecución del editor SQL en MySQL: sentencia a sentencia, con límite de filas, avisos del servidor
//! (`SHOW WARNINGS`) y errores de sintaxis ubicados en línea y columna del script.
//!
//! MySQL no tiene cursores en el protocolo de texto: para no traer tablas enteras, a los SELECT sin
//! LIMIT propio se les añade uno (como hacen otros clientes). Si no se puede, se leen las filas
//! necesarias y se descarta el resto.

use std::sync::Arc;
use std::time::{Duration, Instant};

use mysql_async::prelude::Queryable;
use mysql_async::{Column, Conn, Error, ServerError};

use super::config::Flavor;
use super::lock;
use super::errors::{db_message, is_interrupted, my_error, severity_of, syntax_location, CANCELLED};
use super::values::{columns_meta, row_values};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, RunQueryRequest};
use crate::modules::query::split::{line_and_column, split_statements_with, Dialect, Statement};
use crate::modules::query::transactions;
use crate::modules::shared::db_message::DbMessage;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Tope cuando el usuario elige «sin límite» (igual que el frontend).
pub const UNLIMITED_ROW_CAP: u64 = 10_000;
const SYNTAX_ERROR: u16 = 1064;

pub struct Ctx<'a> {
    pub engine: &'a str,
    pub flavor: Flavor,
    pub default_timeout: u64,
    /// Conexión de solo lectura: candado antes de cada sentencia (ver `lock`).
    pub read_only: bool,
}

/// Tiempo máximo por consulta en esta conexión (0 = sin límite). Si el servidor no lo admite, se ignora.
pub async fn set_timeout(conn: &mut Conn, flavor: Flavor, seconds: u64) {
    let _ = conn.query_drop(flavor.timeout_sql(seconds)).await;
}

pub async fn run_statements(conn: &mut Conn, req: &RunQueryRequest, ctx: &Ctx<'_>) -> Result<Vec<QueryResult>, AppError> {
    let outcome = run_script(conn, req, ctx).await;
    // En solo lectura cada sentencia va en su propia transacción, que ya se cierra (`lock::end`).
    if ctx.read_only || !transactions::may_open(&req.sql) || !in_transaction(conn).await {
        return outcome;
    }
    // Al volver al pool la conexión se reinicia y el servidor la desharía igual, pero en silencio.
    let _ = conn.query_drop("ROLLBACK").await;
    transactions::rolled_back(outcome, ctx.engine, &req.sql)
}

/// ¿Hay una transacción abierta? Fuera de una, `SAVEPOINT` no deja nada y `RELEASE` falla (1305). No hay otra forma
/// que sirva en MySQL, MariaDB y TiDB sin permisos especiales.
async fn in_transaction(conn: &mut Conn) -> bool {
    conn.query_drop("SAVEPOINT nodidb_check").await.is_ok() && conn.query_drop("RELEASE SAVEPOINT nodidb_check").await.is_ok()
}

async fn run_script(conn: &mut Conn, req: &RunQueryRequest, ctx: &Ctx<'_>) -> Result<Vec<QueryResult>, AppError> {
    let timeout = req.timeout_sec.unwrap_or(ctx.default_timeout);
    set_timeout(conn, ctx.flavor, timeout).await;
    let limit = req.limit.unwrap_or(UNLIMITED_ROW_CAP);
    let mut results: Vec<QueryResult> = Vec::new();
    for stmt in split_statements_with(&req.sql, Dialect::MySql) {
        let started = Instant::now();
        let locked = if ctx.read_only { lock::begin(conn, ctx.flavor, &stmt.text).await } else { Ok(()) };
        let outcome = match locked {
            Ok(()) => match run_one(conn, &stmt.text, limit, req.offset).await {
                Ok(r) => warnings(conn, ctx.engine, r).await,
                Err(e) => Err(e),
            },
            Err(e) => Err(e),
        };
        if ctx.read_only {
            lock::end(conn, outcome.is_ok()).await;
        }
        match outcome {
            Ok(r) if timeout > 0 && cut_sleep(&stmt.text, started.elapsed(), timeout) => {
                let mut err = AppError::new(t!("driver.theQueryExceededTheTimeLimit", timeout_sec = timeout)).with_code("TIMEOUT");
                err.notices = results.into_iter().flat_map(|r| r.messages).chain(r.messages).collect();
                return Err(err);
            }
            Ok(r) => results.push(QueryResult { duration_ms: started.elapsed().as_millis() as u64, ..r }),
            Err(e) => {
                let mut err = locate(ctx.engine, e, &req.sql, &stmt);
                // Los resultados previos se descartan: sus avisos viajan con el error.
                err.notices = results.into_iter().flat_map(|r| r.messages).collect();
                return Err(err);
            }
        }
    }
    Ok(results)
}

/// Al llegar al tiempo máximo, `SLEEP` no da error: devuelve 1 y la consulta parece haber ido bien.
fn cut_sleep(sql: &str, elapsed: Duration, timeout_sec: u64) -> bool {
    elapsed >= Duration::from_secs(timeout_sec) && sql.to_ascii_lowercase().contains("sleep")
}

/// Lo leído de una sentencia + cuántas advertencias dejó.
struct Fetched {
    result: QueryResult,
    warnings: u16,
}

async fn run_one(conn: &mut Conn, text: &str, limit: u64, offset: u64) -> Result<Fetched, Error> {
    if !can_append_limit(text) {
        return fetch(conn, text, text, limit, offset).await;
    }
    // Se pide una fila de más para saber si hay más.
    let limited = format!("{text}\nLIMIT {} OFFSET {offset}", limit + 1);
    match fetch(conn, &limited, text, limit, 0).await {
        // El LIMIT añadido no encaja en esta sentencia: se repite tal cual.
        Err(Error::Server(ServerError { code: SYNTAX_ERROR, .. })) => fetch(conn, text, text, limit, offset).await,
        other => other,
    }
}

async fn fetch(conn: &mut Conn, sql: &str, shown: &str, limit: u64, skip: u64) -> Result<Fetched, Error> {
    let mut result = conn.query_iter(sql).await?;
    let columns: Arc<[Column]> = result.columns().unwrap_or_else(|| Arc::from(Vec::new()));
    let mut cells = Cells::shown();
    let mut rows = Vec::new();
    let mut truncated = false;
    let mut skipped = 0u64;
    if !columns.is_empty() {
        while let Some(row) = result.next().await? {
            if skipped < skip {
                skipped += 1;
                continue;
            }
            if rows.len() as u64 >= limit {
                truncated = true;
                break;
            }
            rows.push(row_values(&row, &mut cells));
        }
    }
    let affected = result.affected_rows();
    // Descarta lo que quede (filas de más o conjuntos extra de un CALL).
    result.drop_result().await?;
    let has_columns = !columns.is_empty();
    Ok(Fetched {
        result: QueryResult {
            columns: columns_meta(&columns),
            rows,
            rows_affected: (!has_columns).then_some(affected),
            duration_ms: 0,
            truncated,
            statement: shown.to_string(),
            messages: Vec::new(),
        },
        warnings: conn.get_warnings(),
    })
}

/// Advertencias y notas de la sentencia (datos truncados, conversiones…), como avisos del resultado.
async fn warnings(conn: &mut Conn, engine: &str, f: Fetched) -> Result<QueryResult, Error> {
    if f.warnings == 0 {
        return Ok(f.result);
    }
    let rows: Vec<(String, u32, String)> = conn.query("SHOW WARNINGS").await?;
    let messages: Vec<DbMessage> =
        rows.into_iter().map(|(level, code, text)| db_message(engine, severity_of(&level), code as u16, &text)).collect();
    Ok(QueryResult { messages, ..f.result })
}

/// Error de la sentencia → mensaje estándar, con línea y columna en el script si es de sintaxis.
fn locate(engine: &str, e: Error, sql: &str, stmt: &Statement) -> AppError {
    if is_interrupted(&e) {
        return AppError::new(t!("driver.queryCanceled")).with_code(CANCELLED);
    }
    let position = match &e {
        Error::Server(s) if s.code == SYNTAX_ERROR => syntax_location(&s.message).map(|(line, near)| char_position(&stmt.text, line, &near)),
        _ => None,
    };
    let mut err = my_error(engine, e);
    if err.db.is_none() {
        return err;
    }
    let (line, column) = line_and_column(sql, stmt, position.unwrap_or(1));
    err.line = Some(line);
    err.position = position.map(|_| column);
    err
}

/// Posición (en caracteres, desde 1) del texto `near` a partir de la línea `line` de la sentencia.
fn char_position(text: &str, line: usize, near: &str) -> usize {
    let line_start: usize = text.split('\n').take(line.saturating_sub(1)).map(|l| l.chars().count() + 1).sum();
    if near.is_empty() {
        return text.chars().count().max(1);
    }
    let rest: String = text.chars().skip(line_start).collect();
    // MySQL recorta el fragmento: basta con su comienzo.
    let probe: String = near.chars().take(24).collect();
    match rest.find(&probe) {
        Some(byte) => line_start + rest[..byte].chars().count() + 1,
        None => line_start + 1,
    }
}

/// ¿Es un SELECT al que se puede añadir `LIMIT … OFFSET …` al final sin cambiar su sentido?
pub fn can_append_limit(sql: &str) -> bool {
    let words = top_level_words(sql);
    let first = words.first().map(String::as_str);
    if !matches!(first, Some("select" | "with")) || !words.iter().any(|w| w == "select") {
        return false;
    }
    const BLOCKERS: [&str; 9] = ["limit", "into", "for", "lock", "procedure", "update", "delete", "insert", "replace"];
    !words.iter().any(|w| BLOCKERS.contains(&w.as_str()))
}

/// Palabras fuera de paréntesis, cadenas y comentarios, en minúsculas. Lo que va entre paréntesis
/// (subconsultas, CTE) no cuenta.
fn top_level_words(sql: &str) -> Vec<String> {
    let chars: Vec<char> = sql.chars().collect();
    let mut words = Vec::new();
    let mut depth = 0i32;
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let next = chars.get(i + 1).copied();
        match c {
            '#' => i = skip_line(&chars, i),
            '-' if next == Some('-') => i = skip_line(&chars, i),
            '/' if next == Some('*') => {
                i += 2;
                while i < chars.len() && !(chars[i] == '*' && chars.get(i + 1) == Some(&'/')) {
                    i += 1;
                }
                i += 2;
            }
            '\'' | '"' | '`' => {
                i += 1;
                while i < chars.len() && chars[i] != c {
                    i += if chars[i] == '\\' { 2 } else { 1 };
                }
                i += 1;
            }
            '(' => {
                depth += 1;
                i += 1;
            }
            ')' => {
                depth -= 1;
                i += 1;
            }
            c if c.is_alphabetic() || c == '_' => {
                let start = i;
                while i < chars.len() && (chars[i].is_alphanumeric() || chars[i] == '_' || chars[i] == '$') {
                    i += 1;
                }
                if depth == 0 {
                    words.push(chars[start..i].iter().collect::<String>().to_lowercase());
                }
            }
            _ => i += 1,
        }
    }
    words
}

fn skip_line(chars: &[char], mut i: usize) -> usize {
    while i < chars.len() && chars[i] != '\n' {
        i += 1;
    }
    i
}

#[cfg(test)]
mod tests {
    use super::{can_append_limit, char_position};

    #[test]
    fn decide_si_anadir_limit() {
        assert!(can_append_limit("SELECT * FROM orders"));
        assert!(can_append_limit("select * from t -- comentario"));
        assert!(can_append_limit("WITH x AS (SELECT 1 LIMIT 1) SELECT * FROM x"));
        assert!(can_append_limit("SELECT * FROM t WHERE name = 'limit'"));
        assert!(can_append_limit("SELECT a FROM t UNION SELECT b FROM u"));
        assert!(!can_append_limit("SELECT * FROM t LIMIT 5"));
        assert!(!can_append_limit("SELECT * FROM t FOR UPDATE"));
        assert!(!can_append_limit("SELECT 1 INTO @x"));
        assert!(!can_append_limit("SHOW TABLES"));
        assert!(!can_append_limit("UPDATE t SET a = 1"));
        assert!(!can_append_limit("WITH x AS (SELECT 1) DELETE FROM t"));
    }

    #[test]
    fn ubica_el_fragmento_del_error() {
        assert_eq!(char_position("SELECT *\nFROMM orders", 2, "FROMM orders"), 10);
        assert_eq!(char_position("SELECT * FROM", 1, ""), 13);
    }
}
