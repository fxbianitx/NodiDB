//! Valores de SQLite → JSON. SQLite guarda cada valor con su propio tipo (NULL, INTEGER, REAL, TEXT, BLOB).

use rusqlite::types::ValueRef;
use serde_json::{json, Value};
use crate::modules::query::cells::Cells;

const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;

pub fn to_json(v: ValueRef<'_>, cells: &mut Cells) -> Value {
    match v {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) if i.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() => json!(i),
        ValueRef::Integer(i) => Value::String(i.to_string()),
        ValueRef::Real(f) if f.is_finite() => json!(f),
        ValueRef::Real(f) => Value::String(f.to_string()),
        ValueRef::Text(t) => cells.text(String::from_utf8_lossy(t)),
        ValueRef::Blob(b) => cells.binary(b),
    }
}

/// Tipo a mostrar cuando la columna no tiene tipo declarado (expresiones): el del primer valor.
pub fn value_type(v: &ValueRef<'_>) -> &'static str {
    match v {
        ValueRef::Null => "",
        ValueRef::Integer(_) => "integer",
        ValueRef::Real(_) => "real",
        ValueRef::Text(_) => "text",
        ValueRef::Blob(_) => "blob",
    }
}

/// Identificador entre comillas dobles.
pub fn ident(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}

/// Literal de texto SQL.
pub fn literal(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}
