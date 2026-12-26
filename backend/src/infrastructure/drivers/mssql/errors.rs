//! Errores de SQL Server → mensaje estándar. El código es el número de error (`2627`, `547`…); tabla,
//! columna y restricción salen del texto, que el servidor escribe con comillas («'x'», «"x"»).

use tiberius::error::Error;

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr};

/// Errores de sintaxis: «Incorrect syntax near …» y similares.
pub const SYNTAX_ERRORS: [u32; 3] = [102, 156, 105];

pub fn ms_error(engine: &str, e: Error) -> AppError {
    match e {
        Error::Server(t) => {
            let mut m = db_message(engine, t.code(), t.message());
            if !t.procedure().is_empty() {
                m.context = Some(tr!("driver.inLine", procedure = t.procedure(), line = t.line()));
            }
            AppError::from_db(m)
        }
        Error::Io { message, .. } => AppError::new(t!("driver.couldntConnectToTheServer", message = message)).with_code("CONNECTION"),
        Error::Tls(t) => AppError::new(t!("driver.couldntEstablishTheEncryptedConnectionTls", t = t)).with_code("SSL"),
        Error::Routing { host, port } => AppError::new(t!("driver.theServerRedirectsTo", host = host, port = port)).with_code("CONNECTION"),
        Error::Protocol(p) => AppError::new(t!("driver.sqlServerProtocolError", p = p)).with_code("CONNECTION"),
        other => AppError::new(t!("driver.sqlServerClientError", other = other)),
    }
}

/// ¿Se perdió la conexión? Entonces no se devuelve al pool.
pub fn is_connection_error(e: &AppError) -> bool {
    matches!(e.code.as_deref(), Some("CONNECTION" | "SSL" | "TIMEOUT" | "CANCELLED"))
}

pub fn db_message(engine: &str, code: u32, text: &str) -> DbMessage {
    let mut m = DbMessage::new(engine, Severity::Error, text);
    m.code = Some(code.to_string());
    locate(&mut m, code, text);
    m
}

/// Textos entre comillas `quote`, en orden.
fn quoted(text: &str, quote: char) -> Vec<String> {
    text.split(quote).skip(1).step_by(2).map(str::to_string).collect()
}

/// `dbo.customers` → (Some(dbo), customers). Quita corchetes si los hay.
fn split_qualified(name: &str) -> (Option<String>, String) {
    let clean = |s: &str| s.trim_matches(|c| c == '[' || c == ']').to_string();
    let parts: Vec<&str> = name.split('.').collect();
    match parts.as_slice() {
        [.., schema, table] => (Some(clean(schema)), clean(table)),
        _ => (None, clean(name)),
    }
}

fn locate(m: &mut DbMessage, code: u32, text: &str) {
    let single = quoted(text, '\'');
    let double = quoted(text, '"');
    match code {
        // Violation of PRIMARY KEY constraint 'PK_x'. Cannot insert duplicate key in object 'dbo.t'. The duplicate key value is (1).
        2627 | 2601 => {
            m.constraint = single.first().cloned();
            if let Some(obj) = single.get(1) {
                let (schema, table) = split_qualified(obj);
                m.schema = schema;
                m.table = Some(table);
            }
        }
        // Invalid object name 'dbo.nope'.
        208 => {
            if let Some(name) = single.first() {
                let (schema, table) = split_qualified(name);
                m.schema = schema;
                m.table = Some(table);
            }
        }
        // Invalid column name 'x'. · Ambiguous column name 'x'.
        207 | 209 => m.column = single.first().cloned(),
        // Cannot insert the value NULL into column 'x', table 'db.dbo.t'; column does not allow nulls.
        515 => {
            m.column = single.first().cloned();
            if let Some(obj) = single.get(1) {
                let (schema, table) = split_qualified(obj);
                m.schema = schema;
                m.table = Some(table);
            }
        }
        // The INSERT statement conflicted with the FOREIGN KEY|CHECK constraint "fk". The conflict occurred in
        // database "db", table "dbo.t", column 'c'.
        547 => {
            m.constraint = double.first().cloned();
            if let Some(obj) = double.get(2) {
                let (schema, table) = split_qualified(obj);
                m.schema = schema;
                m.table = Some(table);
            }
            m.column = single.first().cloned();
        }
        // String or binary data would be truncated in table 'db.dbo.t', column 'c'. Truncated value: '…'.
        2628 => {
            if let Some(obj) = single.first() {
                let (schema, table) = split_qualified(obj);
                m.schema = schema;
                m.table = Some(table);
            }
            m.column = single.get(1).cloned();
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extrae_tabla_columna_y_restriccion() {
        let m = db_message("mssql", 2627, "Violation of PRIMARY KEY constraint 'PK_customers'. Cannot insert duplicate key in object 'dbo.customers'. The duplicate key value is (1).");
        assert_eq!((m.constraint.as_deref(), m.schema.as_deref(), m.table.as_deref()), (Some("PK_customers"), Some("dbo"), Some("customers")));

        let m = db_message("mssql", 208, "Invalid object name 'nope'.");
        assert_eq!((m.schema.as_deref(), m.table.as_deref()), (None, Some("nope")));

        let m = db_message("mssql", 207, "Invalid column name 'foo'.");
        assert_eq!(m.column.as_deref(), Some("foo"));

        let m = db_message(
            "mssql",
            547,
            "The INSERT statement conflicted with the FOREIGN KEY constraint \"orders_customer_fk\". The conflict occurred in database \"tienda\", table \"dbo.customers\", column 'id'.",
        );
        assert_eq!(m.constraint.as_deref(), Some("orders_customer_fk"));
        assert_eq!(m.table.as_deref(), Some("customers"));
        assert_eq!(m.column.as_deref(), Some("id"));

        let m = db_message("mssql", 515, "Cannot insert the value NULL into column 'email', table 'tienda.dbo.customers'; column does not allow nulls. UPDATE fails.");
        assert_eq!((m.column.as_deref(), m.table.as_deref()), (Some("email"), Some("customers")));
    }
}
