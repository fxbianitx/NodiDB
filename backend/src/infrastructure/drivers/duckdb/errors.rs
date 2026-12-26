//! Errores de DuckDB → mensaje estándar. DuckDB no tiene SQLSTATE: el texto empieza por el tipo de error
//! («Catalog Error: Table with name x does not exist!»), que se usa como código (`DUCKDB_CATALOG`).

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub const CANCELLED: &str = "CANCELLED";
const ENGINE: &str = "duckdb";

pub fn duckdb_error(e: ::duckdb::Error) -> AppError {
    match &e {
        ::duckdb::Error::DuckDBFailure(_, msg) => {
            let text = msg.clone().unwrap_or_else(|| e.to_string());
            text_error(&text)
        }
        _ => AppError::new(e.to_string()).with_code("DUCKDB"),
    }
}

/// Error a partir del texto del motor (también lo usa el parser de `guard`).
pub fn text_error(text: &str) -> AppError {
    if text.contains("INTERRUPT Error") || text.contains("Interrupted") {
        return AppError::new(t!("driver.queryCanceled")).with_code(CANCELLED);
    }
    if text.contains("Could not set lock on file") {
        return AppError::new(t!("driver.theDuckDBFileIsInUse")).with_code("FILE_IN_USE");
    }
    AppError::from_db(db_message(text))
}

pub fn db_message(text: &str) -> DbMessage {
    let mut m = DbMessage::new(ENGINE, Severity::Error, text);
    m.code = Some(code(text));
    locate(&mut m, text);
    m
}

/// «Parser Error: …» → `DUCKDB_PARSER`; sin prefijo → `DUCKDB`.
fn code(text: &str) -> String {
    let first = text.lines().next().unwrap_or("");
    match first.split_once(" Error:") {
        Some((kind, _)) if !kind.is_empty() && kind.len() < 30 => {
            format!("DUCKDB_{}", kind.to_uppercase().replace(' ', "_"))
        }
        _ => "DUCKDB".into(),
    }
}

/// «Table with name x does not exist», «Referenced column "x" not found», «duplicate key "…"».
fn locate(m: &mut DbMessage, text: &str) {
    let quoted = |after: &str| -> Option<String> {
        let rest = &text[text.find(after)? + after.len()..];
        let rest = rest.trim_start();
        let (open, close) = if rest.starts_with('"') { ('"', '"') } else { (' ', ' ') };
        let body = rest.trim_start_matches(open);
        let end = body.find(close).or_else(|| body.find('!')).unwrap_or(body.len());
        Some(body[..end].trim_end_matches('!').to_string()).filter(|s| !s.is_empty())
    };
    if let Some(t) = quoted("Table with name") {
        m.table = Some(t);
    } else if let Some(c) = quoted("Referenced column") {
        m.column = Some(c);
    }
}

/// La tabla no está en el catálogo: el mismo error que daría el motor, para que se explique igual.
pub fn missing_table(table: &str) -> AppError {
    text_error(&format!("Catalog Error: Table with name {table} does not exist!"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codigo_y_tabla() {
        let m = db_message("Catalog Error: Table with name nope does not exist!\nDid you mean \"orders\"?");
        assert_eq!(m.code.as_deref(), Some("DUCKDB_CATALOG"));
        assert_eq!(m.table.as_deref(), Some("nope"));
        let m = db_message("Binder Error: Referenced column \"foo\" not found in FROM clause!");
        assert_eq!((m.code.as_deref(), m.column.as_deref()), (Some("DUCKDB_BINDER"), Some("foo")));
        assert_eq!(db_message("Invalid Input Error: x").code.as_deref(), Some("DUCKDB_INVALID_INPUT"));
        assert_eq!(text_error("INTERRUPT Error: Interrupted!").code.as_deref(), Some(CANCELLED));
    }
}
