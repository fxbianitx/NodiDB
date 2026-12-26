//! Protecciones de DuckDB que el propio SQL no puede quitar.
//!
//! OJO: `duckdb::Connection::prepare` EJECUTA en silencio todas las sentencias menos la última
//! (`SELECT 1; DROP TABLE t; SELECT 2` borraría `t`). Por eso nada se prepara directamente: todo pasa por
//! `prepare_one`, que cuenta las sentencias con el parser de DuckDB (sin ejecutar nada) y exige una sola.

use std::ffi::{CStr, CString};
use std::ptr;

use ::duckdb::{ffi, Connection, Statement};

use super::errors::{duckdb_error, text_error};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Cuántas sentencias ve el parser de DuckDB. Usa una base en memoria vacía: solo analiza, no ejecuta.
pub fn statement_count(sql: &str) -> Result<usize, AppError> {
    let c_sql = CString::new(sql).map_err(|_| AppError::new(t!("driver.theQueryContainsANullCharacter")).with_code("VALIDATION"))?;
    let internal = || AppError::new(t!("driver.internalErrorWhileParsingTheQuery")).with_code("DUCKDB");
    // SAFETY: cada objeto se crea y se destruye aquí, en orden inverso; los punteros no salen de la función.
    unsafe {
        let mut db: ffi::duckdb_database = ptr::null_mut();
        if ffi::duckdb_open(ptr::null(), &mut db) != ffi::DuckDBSuccess {
            return Err(internal());
        }
        let mut con: ffi::duckdb_connection = ptr::null_mut();
        if ffi::duckdb_connect(db, &mut con) != ffi::DuckDBSuccess {
            ffi::duckdb_close(&mut db);
            return Err(internal());
        }
        let mut extracted: ffi::duckdb_extracted_statements = ptr::null_mut();
        let n = ffi::duckdb_extract_statements(con, c_sql.as_ptr(), &mut extracted);
        let result = if n > 0 {
            Ok(n as usize)
        } else {
            let msg = ffi::duckdb_extract_statements_error(extracted);
            if msg.is_null() {
                Ok(0)
            } else {
                Err(text_error(&CStr::from_ptr(msg).to_string_lossy()))
            }
        };
        ffi::duckdb_destroy_extracted(&mut extracted);
        ffi::duckdb_disconnect(&mut con);
        ffi::duckdb_close(&mut db);
        result
    }
}

/// Prepara `sql` solo si es exactamente UNA sentencia.
pub fn prepare_one<'c>(c: &'c Connection, sql: &str) -> Result<Statement<'c>, AppError> {
    match statement_count(sql)? {
        1 => c.prepare(sql).map_err(duckdb_error),
        0 => Err(AppError::new(t!("driver.theresNoStatementToRun")).with_code("VALIDATION")),
        n => Err(AppError::new(t!("driver.aSingleStatementWasExpectedBut", n = n)).with_code("VALIDATION")),
    }
}

/// Consulta de lectura para exportar y para los agentes: la sentencia va DENTRO de una subconsulta, así que
/// solo puede ser una consulta (SELECT, WITH, FROM, VALUES, DESCRIBE, SUMMARIZE…). Un COMMIT, un DDL, un COPY
/// o un ATTACH ahí dentro son un error de sintaxis; y `prepare_one` impide colar una segunda sentencia.
pub fn read_only_query(sql: &str) -> Result<String, AppError> {
    let body = sql.trim().trim_end_matches(|c: char| c == ';' || c.is_whitespace());
    let wrapped = format!("SELECT * FROM (\n{body}\n) AS nodidb_lectura");
    match statement_count(&wrapped) {
        Ok(1) => Ok(wrapped),
        _ => Err(AppError::new(
            t!("driver.onlyAReadQueryCanBe"),
        )
        .with_code("VALIDATION")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cuenta_sentencias_sin_ejecutar() {
        assert_eq!(statement_count("SELECT 1").unwrap(), 1);
        assert_eq!(statement_count("SELECT ';'; SELECT 2;").unwrap(), 2);
        assert_eq!(statement_count("-- nada").unwrap(), 0);
        assert!(statement_count("SELEC 1").is_err());
    }

    #[test]
    fn solo_consultas_de_lectura() {
        assert!(read_only_query("SELECT 1;").is_ok());
        assert!(read_only_query("WITH t AS (SELECT 1 AS a) FROM t").is_ok());
        for bad in [
            "COMMIT",
            "DROP TABLE t",
            "INSERT INTO t VALUES (1)",
            "COPY t TO 'x.csv'",
            "ATTACH 'otra.duckdb'",
            "SET enable_external_access = true",
            "SELECT 1) AS x; DROP TABLE t; SELECT * FROM (SELECT 1",
        ] {
            assert!(read_only_query(bad).is_err(), "debería rechazar: {bad}");
        }
    }
}
