//! Transacciones que un script deja abiertas (`BEGIN` sin `COMMIT`, o un error a mitad).
//!
//! Cada ejecución del editor es independiente: la conexión vuelve al pool y la siguiente puede usar otra. Una
//! transacción abierta no puede quedarse ahí: se confirmaría sin querer, se perdería en silencio o bloquearía a
//! los demás. Todos los motores hacen lo mismo: se deshace y se avisa.

use super::dtos::QueryResult;
use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::tr;

/// El editor lo reconoce y además lo enseña en un aviso flotante: con varias sentencias, el resultado que se ve
/// primero no es el último (`rolledBackNotice` en `query-editor/utils`).
const ROLLED_BACK: &str = "NODIDB_ROLLED_BACK";
const OPENERS: [&str; 6] = ["begin", "start", "savepoint", "autocommit", "chain", "xa"];

/// ¿La sentencia podría abrir una transacción? Solo sirve para no preguntar al servidor cuando es imposible:
/// ante la duda (la palabra en una cadena, el cuerpo de una función…) dice que sí.
pub fn may_open(sql: &str) -> bool {
    sql.split(|c: char| !c.is_ascii_alphanumeric() && c != '_').any(|w| OPENERS.iter().any(|o| w.eq_ignore_ascii_case(o)))
}

/// Resultado de un script cuya transacción abierta se acaba de deshacer: con el aviso en su último resultado o,
/// si falló, junto al error.
pub fn rolled_back(outcome: Result<Vec<QueryResult>, AppError>, engine: &str, sql: &str) -> Result<Vec<QueryResult>, AppError> {
    let mut notice = DbMessage::new(engine, Severity::Warning, tr!("driver.theScriptLeftATransactionOpen"));
    notice.code = Some(ROLLED_BACK.into());
    match outcome {
        Ok(mut results) => {
            match results.last_mut() {
                Some(last) => last.messages.push(notice),
                None => results.push(QueryResult {
                    columns: Vec::new(),
                    rows: Vec::new(),
                    rows_affected: None,
                    duration_ms: 0,
                    truncated: false,
                    statement: sql.trim().to_string(),
                    messages: vec![notice],
                }),
            }
            Ok(results)
        }
        Err(mut e) => {
            e.notices.push(notice);
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconoce_lo_que_puede_abrir_una_transaccion() {
        for sql in ["BEGIN", "/* a */ begin;", "start transaction", "SET autocommit=0", "commit and chain", "savepoint a", "-- x\nBegin"] {
            assert!(may_open(sql), "{sql}");
        }
        for sql in ["select 1", "update beginner set started = 1", "commit", "select begin_date from t"] {
            assert!(!may_open(sql), "{sql}");
        }
    }

    #[test]
    fn el_aviso_acompana_al_resultado_y_al_error() {
        let ok = rolled_back(Ok(Vec::new()), "sqlite", " begin ").unwrap();
        assert_eq!((ok[0].statement.as_str(), ok[0].messages.len()), ("begin", 1));
        assert_eq!(rolled_back(Err(AppError::new("x")), "sqlite", "").unwrap_err().notices.len(), 1);
    }
}
