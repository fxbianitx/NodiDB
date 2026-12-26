//! Errores y advertencias de MySQL → mensaje estándar. El código es el número de error del servidor
//! (`1062`, `1146`…), que es más concreto que el SQLSTATE; tabla, columna y restricción salen del texto.

use mysql_async::{Error, ServerError};

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub const CANCELLED: &str = "CANCELLED";
/// «Query execution was interrupted»: lo que devuelve el servidor tras `KILL QUERY`.
pub const INTERRUPTED: u16 = 1317;

pub fn my_error(engine: &str, e: Error) -> AppError {
    match e {
        Error::Server(s) => AppError::from_db(db_message(engine, Severity::Error, s.code, &s.message)),
        Error::Io(io) => AppError::new(t!("driver.couldntConnectToTheServer3", io = io)).with_code("CONNECTION"),
        Error::Driver(d) => AppError::new(t!("driver.mySQLClientError", d = d)).with_code("CONNECTION"),
        Error::Url(u) => AppError::new(u.to_string()).with_code("VALIDATION"),
        Error::Other(o) => AppError::new(o.to_string()),
    }
}

pub fn is_interrupted(e: &Error) -> bool {
    matches!(e, Error::Server(ServerError { code: INTERRUPTED, .. }))
}

/// ¿Falla de TLS? (para el modo `preferred`: reintentar sin cifrar).
pub fn is_tls_unsupported(e: &Error) -> bool {
    let text = e.to_string().to_lowercase();
    text.contains("ssl") || text.contains("tls")
}

/// Una fila de `SHOW WARNINGS` (Level, Code, Message) o un error del servidor.
pub fn db_message(engine: &str, severity: Severity, code: u16, text: &str) -> DbMessage {
    let mut m = DbMessage::new(engine, severity, text);
    m.code = Some(code.to_string());
    locate(&mut m, code, text);
    m
}

pub fn severity_of(level: &str) -> Severity {
    match level.to_ascii_lowercase().as_str() {
        "error" => Severity::Error,
        "warning" => Severity::Warning,
        _ => Severity::Notice,
    }
}

/// Textos entre comillas simples ('x') o invertidas (`x`), en orden.
fn quoted(text: &str, quote: char) -> Vec<String> {
    text.split(quote).skip(1).step_by(2).map(str::to_string).collect()
}

/// `tienda.customers` → (Some(tienda), customers).
fn split_qualified(name: &str) -> (Option<String>, String) {
    match name.split_once('.') {
        Some((s, t)) => (Some(s.to_string()), t.to_string()),
        None => (None, name.to_string()),
    }
}

fn locate(m: &mut DbMessage, code: u16, text: &str) {
    let single = quoted(text, '\'');
    let first = single.first().cloned();
    match code {
        // Duplicate entry 'x' for key 'customers.email'
        1062 => {
            if let Some(key) = single.get(1) {
                let (table, constraint) = split_qualified(key);
                m.table = table;
                m.constraint = Some(constraint);
            }
        }
        // Table 'tienda.foo' doesn't exist · Unknown table 'tienda.foo' · Table 'foo' already exists
        1146 | 1051 | 1050 => {
            if let Some(name) = first {
                let (schema, table) = split_qualified(&name);
                m.schema = schema;
                m.table = Some(table);
            }
        }
        // Unknown column 'x' in 'field list' · Column 'x' cannot be null · Data too long for column 'x'
        // · Out of range value for column 'x' · Incorrect integer value: 'abc' for column 'x'
        1054 | 1048 | 1406 | 1264 | 1366 | 1265 => {
            let col = if code == 1366 { single.get(1).cloned() } else { first };
            m.column = col.map(|c| split_qualified(&c).1);
        }
        // Column 'x' in field list is ambiguous
        1052 => m.column = first,
        // ... a foreign key constraint fails (`tienda`.`orders`, CONSTRAINT `fk` FOREIGN KEY (`c`) REFERENCES `t` (`id`))
        1451 | 1452 => {
            let ticks = quoted(text, '`');
            m.schema = ticks.first().cloned();
            m.table = ticks.get(1).cloned();
            m.constraint = ticks.get(2).cloned();
            m.column = ticks.get(3).cloned();
        }
        // Check constraint 'x' is violated.
        3819 => m.constraint = first,
        _ => {}
    }
}

/// Posición del error de sintaxis (1064): «… near 'FROMM x' at line 2». Devuelve (línea dentro de la
/// sentencia, texto cercano); el texto vacío significa «al final».
pub fn syntax_location(text: &str) -> Option<(usize, String)> {
    let near = text.find("near '")? + "near '".len();
    let at = text.rfind("' at line ")?;
    if at < near {
        return None;
    }
    let line = text[at + "' at line ".len()..].trim().parse().ok()?;
    Some((line, text[near..at].to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extrae_tabla_columna_y_restriccion() {
        let m = db_message("mysql", Severity::Error, 1062, "Duplicate entry 'a@b.c' for key 'customers.email'");
        assert_eq!((m.table.as_deref(), m.constraint.as_deref()), (Some("customers"), Some("email")));

        let m = db_message("mysql", Severity::Error, 1146, "Table 'tienda.nope' doesn't exist");
        assert_eq!((m.schema.as_deref(), m.table.as_deref()), (Some("tienda"), Some("nope")));

        let m = db_message("mysql", Severity::Error, 1054, "Unknown column 'o.foo' in 'field list'");
        assert_eq!(m.column.as_deref(), Some("foo"));

        let m = db_message(
            "mysql",
            Severity::Error,
            1452,
            "Cannot add or update a child row: a foreign key constraint fails (`tienda`.`orders`, CONSTRAINT `orders_customer_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`))",
        );
        assert_eq!(m.table.as_deref(), Some("orders"));
        assert_eq!(m.constraint.as_deref(), Some("orders_customer_fk"));
        assert_eq!(m.column.as_deref(), Some("customer_id"));
        assert_eq!(m.code.as_deref(), Some("1452"));
    }

    #[test]
    fn ubica_errores_de_sintaxis() {
        let text = "You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'FROMM orders' at line 2";
        assert_eq!(syntax_location(text), Some((2, "FROMM orders".into())));
        let end = "... for the right syntax to use near '' at line 1";
        assert_eq!(syntax_location(end), Some((1, String::new())));
    }
}
