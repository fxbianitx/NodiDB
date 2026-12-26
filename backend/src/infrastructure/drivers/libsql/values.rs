//! Valores de Hrana (`{ "type": "integer", "value": "1" }`) → JSON de NodiDB.

use base64::engine::general_purpose::STANDARD_NO_PAD;
use base64::Engine;
use serde_json::{json, Value};
use crate::modules::query::cells::Cells;

const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;

pub fn to_json(v: &Value, cells: &mut Cells) -> Value {
    match v["type"].as_str() {
        Some("integer") => match v["value"].as_str().and_then(|s| s.parse::<i64>().ok()) {
            Some(i) if i.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() => json!(i),
            _ => v["value"].clone(),
        },
        Some("float") => match v["value"].as_f64() {
            Some(f) if f.is_finite() => json!(f),
            _ => Value::String(v["value"].to_string()),
        },
        Some("text") => cells.text(v["value"].as_str().unwrap_or_default()),
        Some("blob") => {
            let b64 = v["base64"].as_str().unwrap_or_default().trim_end_matches('=');
            cells.binary(&STANDARD_NO_PAD.decode(b64).unwrap_or_default())
        }
        _ => Value::Null,
    }
}

/// Tipo a mostrar cuando la columna no tiene tipo declarado (expresiones): el del primer valor.
pub fn value_type(v: &Value) -> &'static str {
    match v["type"].as_str() {
        Some("integer") => "integer",
        Some("float") => "real",
        Some("text") => "text",
        Some("blob") => "blob",
        _ => "",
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn convierte() {
        assert_eq!(to_json(&json!({ "type": "integer", "value": "7" }), &mut Cells::shown()), json!(7));
        assert_eq!(to_json(&json!({ "type": "integer", "value": "9007199254740993" }), &mut Cells::shown()), json!("9007199254740993"));
        assert_eq!(to_json(&json!({ "type": "blob", "base64": "AP8" }), &mut Cells::shown()), json!("(binario 2 B)"));
        assert_eq!(to_json(&json!({ "type": "null" }), &mut Cells::shown()), Value::Null);
    }
}
