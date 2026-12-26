//! Errores de libSQL → mensaje estándar. Hrana devuelve `{ message: "SQLite error: no such table: x", code }`.

use reqwest::StatusCode;
use serde_json::Value;

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr, without_os_code};

const ENGINE: &str = "libsql";

pub fn http_error(e: reqwest::Error) -> AppError {
    let what = if e.is_connect() { tr!("driver.couldntConnectToTheLibSQLServer") } else { tr!("driver.communicationErrorWithLibSQL") };
    let mut detail = String::new();
    let mut src: Option<&dyn std::error::Error> = Some(&e);
    while let Some(s) = src {
        detail = s.to_string();
        src = s.source();
    }
    AppError::new(format!("{what}: {}", without_os_code(detail))).with_code("CONNECTION")
}

pub fn status_error(status: StatusCode, body: &str) -> AppError {
    if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
        return AppError::new(t!("driver.libSQLRejectedTheAccessTokenMissing")).with_code("AUTH");
    }
    let msg = serde_json::from_str::<Value>(body).ok().and_then(|v| v["error"].as_str().map(str::to_string)).unwrap_or_else(|| body.to_string());
    AppError::new(t!("driver.libSQLResponded", status = status, msg = msg)).with_code("LIBSQL")
}

/// `{ message, code }` de Hrana. «(at offset N)» → posición (1 = primer carácter de la sentencia).
pub fn hrana_error(e: &Value) -> AppError {
    let raw = e["message"].as_str().map_or_else(|| tr!("driver.libSQLError"), str::to_string);
    let text = raw.trim_start_matches("SQLite error: ").trim_start_matches("SQL input error: ");
    let mut m = DbMessage::new(ENGINE, Severity::Error, text);
    m.code = e["code"].as_str().map(str::to_string).or_else(|| Some("LIBSQL".into()));
    let after = |p: &str| text.find(p).map(|i| text[i + p.len()..].trim().to_string());
    if let Some(t) = after("no such table:") {
        let (schema, table) = t.rsplit_once('.').map(|(s, t)| (Some(s.to_string()), t.to_string())).unwrap_or((None, t));
        m.schema = schema;
        m.table = Some(table);
    } else if let Some(c) = after("no such column:") {
        m.column = Some(c.rsplit('.').next().unwrap_or(&c).to_string());
    }
    let mut err = AppError::from_db(m);
    err.position = text
        .find("(at offset ")
        .and_then(|i| text[i + 11..].split(|c: char| !c.is_ascii_digit()).next()?.parse::<u32>().ok())
        .map(|o| o + 1);
    if raw.contains("SQL_MANY_STATEMENTS") || e["code"] == "SQL_MANY_STATEMENTS" {
        err = err.with_text(t!("driver.onlyOneStatementIsAllowed"));
    }
    err
}

/// La tabla no está en el catálogo: el mismo error que daría el motor, para que se explique igual.
pub fn missing_table(schema: &str, table: &str) -> AppError {
    hrana_error(&serde_json::json!({ "message": format!("no such table: {schema}.{table}"), "code": "SQLITE_UNKNOWN" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn tabla_y_posicion() {
        let e = hrana_error(&json!({ "message": "SQLite error: no such table: main.nope", "code": "SQLITE_UNKNOWN" }));
        let db = e.db.clone().unwrap();
        assert_eq!((db.schema.as_deref(), db.table.as_deref()), (Some("main"), Some("nope")));
        let e = hrana_error(&json!({ "message": "SQL input error: near \"=\": syntax error (at offset 33)", "code": "SQL_INPUT_ERROR" }));
        assert_eq!((e.code.as_deref(), e.position), (Some("SQL_INPUT_ERROR"), Some(34)));
    }
}
