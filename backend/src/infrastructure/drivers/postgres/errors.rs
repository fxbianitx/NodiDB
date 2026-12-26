//! Errores de PostgreSQL → `AppError` con mensajes claros.

use std::error::Error as _;

use tokio_postgres::error::{DbError, Severity as PgSeverity};

use crate::modules::shared::db_message::{DbMessage, Severity};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, Text};

pub const ENGINE: &str = "postgres";

pub fn pg_error(e: tokio_postgres::Error) -> AppError {
    if let Some(db) = e.as_db_error() {
        return AppError::from_db(db_message(db));
    }
    let mut raw = e.to_string();
    let mut source = e.source();
    while let Some(s) = source {
        raw.push_str(": ");
        raw.push_str(&s.to_string());
        source = s.source();
    }
    AppError::new(friendly(&raw)).with_code("CONNECTION")
}

/// Error, advertencia o aviso del servidor → mensaje estándar (con su SQLSTATE y campos).
pub fn db_message(db: &DbError) -> DbMessage {
    let severity = match db.parsed_severity() {
        Some(PgSeverity::Warning) => Severity::Warning,
        Some(PgSeverity::Notice) => Severity::Notice,
        Some(PgSeverity::Info | PgSeverity::Log | PgSeverity::Debug) => Severity::Info,
        _ => match db.severity() {
            "WARNING" => Severity::Warning,
            "NOTICE" => Severity::Notice,
            "INFO" | "LOG" | "DEBUG" => Severity::Info,
            _ => Severity::Error,
        },
    };
    let own = |v: Option<&str>| v.map(str::to_string);
    DbMessage {
        code: Some(db.code().code().to_string()),
        detail: own(db.detail()),
        hint: own(db.hint()),
        context: own(db.where_()),
        schema: own(db.schema()),
        table: own(db.table()),
        column: own(db.column()),
        constraint: own(db.constraint()),
        data_type: own(db.datatype()),
        ..DbMessage::new(ENGINE, severity, db.message())
    }
}

fn friendly(raw: &str) -> Text {
    let lower = raw.to_lowercase();
    // Ya había conexión: se cortó a mitad.
    if lower.contains("connection closed") || lower.contains("communicating with the server") {
        return t!("driver.theConnectionWasLost", raw = raw);
    }
    let reason = if lower.contains("connection refused") {
        t!("driver.theServerRefusedTheConnectionIs")
    } else if lower.contains("timed out") || lower.contains("timeout") {
        t!("driver.theWaitTimedOut")
    } else if lower.contains("lookup") || lower.contains("nodename") || lower.contains("not known") {
        t!("driver.theHostNameCouldntBeResolved")
    } else if lower.contains("server does not support tls") {
        t!("driver.theServerDoesntSupportSslChange")
    } else if lower.contains("certificate") {
        t!("driver.theServersSslCertificateIsntValid")
    } else {
        return t!("driver.couldntConnect2", raw = raw);
    };
    t!("driver.couldntConnect", reason = reason, raw = raw)
}

pub fn pool_error(e: deadpool_postgres::PoolError) -> AppError {
    match e {
        deadpool_postgres::PoolError::Backend(e) => pg_error(e),
        other => AppError::new(t!("driver.couldntGetAConnection", other = other)).with_code("CONNECTION"),
    }
}

/// La tabla no está en el catálogo: el mismo error que daría el motor, para que se explique igual.
pub fn missing_table(schema: &str, table: &str) -> AppError {
    AppError::from_db(DbMessage {
        code: Some("42P01".into()),
        schema: Some(schema.to_string()),
        table: Some(table.to_string()),
        ..DbMessage::new(ENGINE, Severity::Error, format!("relation \"{schema}.{table}\" does not exist"))
    })
}
