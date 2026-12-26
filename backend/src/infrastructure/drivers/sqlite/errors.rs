//! Errores de SQLite → mensaje estándar. SQLite no tiene SQLSTATE: el código es el nombre del código
//! extendido (`SQLITE_CONSTRAINT_UNIQUE`) y la tabla/columna se sacan del texto del motor.

use rusqlite::ErrorCode;

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub const CANCELLED: &str = "CANCELLED";
const ENGINE: &str = "sqlite";

pub fn sqlite_error(e: rusqlite::Error) -> AppError {
    match &e {
        rusqlite::Error::SqliteFailure(f, msg) => {
            if f.code == ErrorCode::OperationInterrupted {
                return AppError::new(t!("driver.queryCanceled")).with_code(CANCELLED);
            }
            let text = msg.clone().unwrap_or_else(|| f.to_string());
            AppError::from_db(db_message(f.extended_code, &text))
        }
        // Errores al preparar (columna/tabla inexistente, sintaxis…): SQLite da el desplazamiento del token.
        rusqlite::Error::SqlInputError { error, msg, offset, .. } => {
            let mut err = AppError::from_db(db_message(error.extended_code, msg));
            // Desplazamiento en bytes dentro de la sentencia; `run` lo pasa a línea y columna del script.
            err.position = u32::try_from(*offset).ok();
            err
        }
        _ => AppError::new(e.to_string()).with_code("SQLITE"),
    }
}

fn db_message(extended: i32, text: &str) -> DbMessage {
    let mut m = DbMessage::new(ENGINE, Severity::Error, text);
    m.code = Some(code_name(extended));
    locate(&mut m, text);
    m
}

/// «UNIQUE constraint failed: customers.email», «no such table: main.foo», «no such column: x»…
fn locate(m: &mut DbMessage, text: &str) {
    let after = |prefix: &str| text.find(prefix).map(|i| text[i + prefix.len()..].trim().to_string());
    let split = |q: &str| -> (Option<String>, String) {
        match q.rsplit_once('.') {
            Some((t, c)) => (Some(t.to_string()), c.to_string()),
            None => (None, q.to_string()),
        }
    };
    if let Some(rest) = after("constraint failed:") {
        // Puede listar varias columnas («t.a, t.b»): tabla de la primera, columnas en orden.
        let parts: Vec<(Option<String>, String)> = rest.split(',').map(|p| split(p.trim())).collect();
        m.table = parts.first().and_then(|p| p.0.clone());
        let cols: Vec<String> = parts.into_iter().map(|p| p.1).collect();
        if !cols.is_empty() && m.table.is_some() {
            m.column = Some(cols.join(", "));
        } else {
            m.constraint = Some(rest);
        }
    } else if let Some(rest) = after("no such table:") {
        let (schema, table) = split(&rest);
        m.schema = schema;
        m.table = Some(table);
    } else if let Some(rest) = after("no such column:") {
        let (table, column) = split(&rest);
        m.table = table;
        m.column = Some(column);
    } else if let Some(rest) = after("ambiguous column name:") {
        m.column = Some(rest);
    } else if let (Some(i), true) = (text.find("table "), text.ends_with("already exists")) {
        m.table = Some(text[i + 6..text.len() - "already exists".len()].trim().to_string());
    }
}

/// Nombre del código extendido de SQLite (https://sqlite.org/rescode.html).
fn code_name(extended: i32) -> String {
    let name = match extended {
        275 => "SQLITE_CONSTRAINT_CHECK",
        531 => "SQLITE_CONSTRAINT_COMMITHOOK",
        787 => "SQLITE_CONSTRAINT_FOREIGNKEY",
        1043 => "SQLITE_CONSTRAINT_FUNCTION",
        1299 => "SQLITE_CONSTRAINT_NOTNULL",
        1555 => "SQLITE_CONSTRAINT_PRIMARYKEY",
        1811 => "SQLITE_CONSTRAINT_TRIGGER",
        2067 => "SQLITE_CONSTRAINT_UNIQUE",
        2323 => "SQLITE_CONSTRAINT_VTAB",
        2579 => "SQLITE_CONSTRAINT_ROWID",
        3091 => "SQLITE_CONSTRAINT_DATATYPE",
        264 => "SQLITE_READONLY_RECOVERY",
        520 => "SQLITE_READONLY_CANTLOCK",
        776 => "SQLITE_READONLY_ROLLBACK",
        1032 => "SQLITE_READONLY_DBMOVED",
        517 => "SQLITE_BUSY_SNAPSHOT",
        261 => "SQLITE_BUSY_RECOVERY",
        262 => "SQLITE_LOCKED_SHAREDCACHE",
        _ => match extended & 0xff {
            1 => "SQLITE_ERROR",
            2 => "SQLITE_INTERNAL",
            3 => "SQLITE_PERM",
            4 => "SQLITE_ABORT",
            5 => "SQLITE_BUSY",
            6 => "SQLITE_LOCKED",
            7 => "SQLITE_NOMEM",
            8 => "SQLITE_READONLY",
            9 => "SQLITE_INTERRUPT",
            10 => "SQLITE_IOERR",
            11 => "SQLITE_CORRUPT",
            13 => "SQLITE_FULL",
            14 => "SQLITE_CANTOPEN",
            17 => "SQLITE_SCHEMA",
            18 => "SQLITE_TOOBIG",
            19 => "SQLITE_CONSTRAINT",
            20 => "SQLITE_MISMATCH",
            21 => "SQLITE_MISUSE",
            23 => "SQLITE_AUTH",
            25 => "SQLITE_RANGE",
            26 => "SQLITE_NOTADB",
            _ => return format!("SQLITE_{extended}"),
        },
    };
    name.to_string()
}

/// La tabla no está en el catálogo: el mismo error que daría el motor, para que se explique igual.
pub fn missing_table(schema: &str, table: &str) -> AppError {
    AppError::from_db(db_message(rusqlite::ffi::SQLITE_ERROR, &format!("no such table: {schema}.{table}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extrae_tabla_y_columna() {
        let m = db_message(2067, "UNIQUE constraint failed: customers.email");
        assert_eq!(m.code.as_deref(), Some("SQLITE_CONSTRAINT_UNIQUE"));
        assert_eq!((m.table.as_deref(), m.column.as_deref()), (Some("customers"), Some("email")));
        let m = db_message(1, "no such table: main.nope");
        assert_eq!((m.schema.as_deref(), m.table.as_deref()), (Some("main"), Some("nope")));
        let m = db_message(1, "no such column: o.foo");
        assert_eq!((m.table.as_deref(), m.column.as_deref()), (Some("o"), Some("foo")));
        let m = db_message(1, "table orders already exists");
        assert_eq!(m.table.as_deref(), Some("orders"));
        assert_eq!(db_message(8, "attempt to write a readonly database").code.as_deref(), Some("SQLITE_READONLY"));
    }
}
