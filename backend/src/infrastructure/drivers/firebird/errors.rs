//! Errores de Firebird → mensaje estándar. El código es el SQLSTATE si lo hay; si no, `FB<sqlcode>`.
//! El texto de Firebird pone el objeto en la línea siguiente («Table unknown\n-PEDIDOS»): se usa para ubicarlo.

use rsfbclient::FbError;

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, Text};

pub const CANCELLED: &str = "CANCELLED";
const ENGINE: &str = "firebird";
/// `isc_cancelled`: la consulta se canceló (fb_cancel_raise).
const ISC_CANCELLED: u32 = 335_544_794;
/// La conexión se perdió: error de red al leer o escribir, conexión con la base perdida o cerrada desde el servidor.
const ISC_LOST: [u32; 4] = [335_544_726, 335_544_727, 335_544_741, 335_544_856];

pub fn fb_error(e: FbError) -> AppError {
    match e {
        FbError::Sql { msg, code, diagnostics } => {
            if diagnostics.gds_codes.contains(&ISC_CANCELLED) {
                return AppError::new(t!("driver.queryCanceled")).with_code(CANCELLED);
            }
            if diagnostics.gds_codes.iter().any(|c| ISC_LOST.contains(c)) {
                return AppError::new(t!("driver.theConnectionToFirebirdWasLost", e = msg)).with_code("CONNECTION");
            }
            let code = diagnostics.sql_state.clone().unwrap_or_else(|| format!("FB{code}"));
            AppError::from_db(db_message(&msg, &code))
        }
        FbError::Io(e) => AppError::new(t!("driver.theConnectionToFirebirdWasLost", e = e)).with_code("CONNECTION"),
        // El cliente no da código: es su texto cuando el servidor cierra (al reiniciarse, por ejemplo).
        FbError::Other(msg) if msg.contains("Connection closed") => AppError::new(t!("driver.theConnectionToFirebirdWasLost", e = msg)).with_code("CONNECTION"),
        FbError::Other(msg) => AppError::new(msg).with_code("FIREBIRD"),
    }
}

pub fn db_message(text: &str, code: &str) -> DbMessage {
    let mut m = DbMessage::new(ENGINE, Severity::Error, text);
    m.code = Some(code.to_string());
    let after = |marker: &str| -> Option<String> {
        let mut lines = text.lines().map(|l| l.trim().trim_start_matches('-'));
        lines.find(|l| l.eq_ignore_ascii_case(marker))?;
        lines.next().map(|l| l.trim_matches('"').to_string()).filter(|s| !s.is_empty())
    };
    if let Some(t) = after("Table unknown") {
        m.table = Some(t);
    } else if let Some(c) = after("Column unknown") {
        m.column = Some(c);
    }
    m
}

/// Rechazo propio del modo solo lectura (antes de llegar al servidor).
pub fn read_only(what: Text) -> AppError {
    AppError::new(t!("driver.theConnectionIsReadOnlyIsnt", what = what)).with_code("READ_ONLY")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ubica_tabla_y_columna() {
        let m = db_message("Dynamic SQL Error\nSQL error code = -204\nTable unknown\nPEDIDOZ\nAt line 1, column 15", "42S02");
        assert_eq!((m.code.as_deref(), m.table.as_deref()), (Some("42S02"), Some("PEDIDOZ")));
        let m = db_message("Dynamic SQL Error\n-Column unknown\n-FOO", "42S22");
        assert_eq!(m.column.as_deref(), Some("FOO"));
    }
}
