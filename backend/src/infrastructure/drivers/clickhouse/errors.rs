//! Errores de ClickHouse → mensaje estándar. El servidor responde
//! «Code: 60. DB::Exception: Unknown table … (UNKNOWN_TABLE) (version 25.8…)»: el nombre entre paréntesis es el código.

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{tr, without_os_code};

const ENGINE: &str = "clickhouse";

pub fn http_error(e: reqwest::Error) -> AppError {
    let what = if e.is_connect() {
        tr!("driver.couldntConnectToTheClickHouseServer")
    } else if e.is_timeout() {
        tr!("driver.theClickHouseServerDidntRespondIn")
    } else {
        tr!("driver.communicationErrorWithClickHouse")
    };
    // La causa (DNS, certificado, conexión rechazada…) está en la cadena de errores.
    let mut detail = String::new();
    let mut src: Option<&dyn std::error::Error> = Some(&e);
    while let Some(s) = src {
        detail = s.to_string();
        src = s.source();
    }
    AppError::new(format!("{what}: {}", without_os_code(detail))).with_code("CONNECTION")
}

pub fn server_error(text: &str) -> AppError {
    let mut e = AppError::from_db(db_message(text));
    e.position = failed_at(text);
    if matches!(e.code.as_deref(), Some("QUERY_WAS_CANCELLED")) {
        return AppError::cancelled();
    }
    if matches!(e.code.as_deref(), Some("TIMEOUT_EXCEEDED")) {
        e.code = Some("TIMEOUT".into());
    }
    e
}

/// «failed at position 9» (1 = primer carácter de la sentencia).
fn failed_at(text: &str) -> Option<u32> {
    let rest = &text[text.find("failed at position ")? + "failed at position ".len()..];
    rest.split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()
}

pub fn db_message(text: &str) -> DbMessage {
    let text = text.trim();
    // Sin «Code: N. DB::Exception: » delante ni «(version …)» detrás.
    let body = text.split_once("DB::Exception: ").map(|(_, b)| b).unwrap_or(text);
    let body = body.rsplit_once(" (version ").map(|(b, _)| b).unwrap_or(body);
    let (message, code) = match body.rsplit_once(" (") {
        Some((msg, name)) if name.ends_with(')') && name[..name.len() - 1].chars().all(|c| c.is_ascii_uppercase() || c == '_') => {
            (msg.trim_end_matches('.').to_string(), Some(name[..name.len() - 1].to_string()))
        }
        _ => (body.to_string(), None),
    };
    let mut m = DbMessage::new(ENGINE, Severity::Error, message.clone());
    m.code = code.or_else(|| Some("CLICKHOUSE".into()));
    // «Unknown table expression identifier 'nope'», «Table default.x does not exist».
    if let Some(i) = message.find("identifier '") {
        let rest = &message[i + 12..];
        m.column = rest.split('\'').next().map(str::to_string);
        if message.contains("table expression") {
            m.table = m.column.take();
        }
    } else if let Some(rest) = message.strip_prefix("Table ") {
        m.table = rest.split(' ').next().map(|t| t.rsplit('.').next().unwrap_or(t).to_string());
    }
    m
}

/// La tabla no está en el catálogo: el mismo error que daría el motor, para que se explique igual.
pub fn missing_table(db: &str, table: &str) -> AppError {
    server_error(&format!("Table {db}.{table} does not exist. (UNKNOWN_TABLE)"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codigo_mensaje_y_tabla() {
        let m = db_message("Code: 60. DB::Exception: Unknown table expression identifier 'nope' in scope SELECT * FROM nope. (UNKNOWN_TABLE) (version 25.8.33.6 (official build))");
        assert_eq!(m.code.as_deref(), Some("UNKNOWN_TABLE"));
        assert_eq!(m.table.as_deref(), Some("nope"));
        assert!(m.message.starts_with("Unknown table expression"));
        let e = server_error("Code: 62. DB::Exception: Syntax error: failed at position 9 (end of query): ;. (SYNTAX_ERROR) (version 25.8)");
        assert_eq!((e.code.as_deref(), e.position), (Some("SYNTAX_ERROR"), Some(9)));
        assert_eq!(server_error("Code: 164. DB::Exception: dev: Cannot execute query in readonly mode. (READONLY) (version 1)").code.as_deref(), Some("READONLY"));
    }
}
