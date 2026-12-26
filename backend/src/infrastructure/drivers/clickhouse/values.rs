//! Valores de ClickHouse (JSON del formato `JSONCompactEachRow…`) → JSON de NodiDB, y citado de nombres.

use serde_json::{json, Value};

use crate::modules::query::cells::Cells;

const MAX_SAFE_INT: i128 = 9_007_199_254_740_991;

/// `Nullable(LowCardinality(Int64))` → `Int64`.
pub fn base_type(t: &str) -> &str {
    let mut t = t.trim();
    loop {
        match t.strip_prefix("Nullable(").or_else(|| t.strip_prefix("LowCardinality(")) {
            Some(inner) => t = inner.strip_suffix(')').unwrap_or(inner),
            None => return t,
        }
    }
}

fn is_integer(t: &str) -> bool {
    let t = base_type(t);
    let bits = t.strip_prefix("UInt").or_else(|| t.strip_prefix("Int")).unwrap_or("");
    !bits.is_empty() && bits.chars().all(|c| c.is_ascii_digit())
}

/// Los enteros grandes llegan como texto: si caben sin perder precisión en JavaScript, como número.
pub fn to_json(v: Value, data_type: &str, cells: &mut Cells) -> Value {
    match v {
        Value::String(s) if is_integer(data_type) => match s.parse::<i128>() {
            Ok(i) if i.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() => json!(i as i64),
            _ => Value::String(s),
        },
        Value::String(s) => cells.text(s),
        other => other,
    }
}

/// Tipo para mostrar: en minúsculas como los demás motores, sin `Nullable(…)` ni `LowCardinality(…)`.
pub fn display_type(t: &str) -> String {
    base_type(t).to_string()
}

/// Identificador entre comillas invertidas.
pub fn ident(s: &str) -> String {
    format!("`{}`", s.replace('\\', "\\\\").replace('`', "\\`"))
}

/// Literal de texto SQL (ClickHouse admite `\` como escape dentro de las comillas).
pub fn literal(s: &str) -> String {
    format!("'{}'", s.replace('\\', "\\\\").replace('\'', "\\'"))
}

/// Partes de `Tuple(a Int32, b Array(String))` separadas por comas, sin contar las de dentro de otros tipos.
fn type_args<'a>(t: &'a str, name: &str) -> Option<Vec<&'a str>> {
    let args = t.strip_prefix(name)?.strip_prefix('(')?.strip_suffix(')')?;
    let (mut out, mut depth, mut from, mut quoted) = (Vec::new(), 0, 0, false);
    for (i, c) in args.char_indices() {
        match c {
            '\'' => quoted = !quoted,
            '(' if !quoted => depth += 1,
            ')' if !quoted => depth -= 1,
            ',' if !quoted && depth == 0 => {
                out.push(args[from..i].trim());
                from = i + 1;
            }
            _ => {}
        }
    }
    out.push(args[from..].trim());
    Some(out)
}

/// Lista, mapa o tupla (JSON) como literal: `['a', 'b']`, `{'k': 1}`, `(1, 'x')`. Otros tipos (`JSON`), como texto.
pub fn nested_literal(v: &Value, data_type: &str) -> String {
    let t = base_type(data_type);
    let join = |parts: Vec<String>| parts.join(", ");
    match v {
        Value::Null => "NULL".into(),
        Value::String(s) => literal(s),
        Value::Array(items) => {
            if let Some(elem) = type_args(t, "Array") {
                format!("[{}]", join(items.iter().map(|i| nested_literal(i, elem[0])).collect()))
            } else if let Some(types) = type_args(t, "Tuple") {
                format!("tuple({})", join(items.iter().zip(types).map(|(i, t)| nested_literal(i, t)).collect()))
            } else {
                literal(&v.to_string())
            }
        }
        Value::Object(fields) => {
            if let Some(types) = type_args(t, "Map") {
                let value_type = types.get(1).copied().unwrap_or("String");
                format!("map({})", join(fields.iter().map(|(k, i)| format!("{}, {}", literal(k), nested_literal(i, value_type))).collect()))
            } else if let Some(types) = type_args(t, "Tuple") {
                // Con nombres: `Tuple(a Int32, b String)`.
                let part = |t: &str| {
                    let named = t.strip_prefix('`').and_then(|rest| rest.split_once("` ")).or_else(|| t.split_once(' '));
                    named.map_or("NULL".into(), |(n, t)| nested_literal(fields.get(n).unwrap_or(&Value::Null), t))
                };
                format!("tuple({})", join(types.into_iter().map(part).collect()))
            } else {
                literal(&v.to_string())
            }
        }
        other => other.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enteros_y_tipos() {
        let to_json = |v, t| super::to_json(v, t, &mut Cells::shown());
        assert_eq!(to_json(json!("5"), "Nullable(Int64)"), json!(5));
        assert_eq!(to_json(json!("18446744073709551615"), "UInt64"), json!("18446744073709551615"));
        assert_eq!(to_json(json!("1.50"), "Decimal(18, 2)"), json!("1.50"));
        assert_eq!(to_json(json!("7"), "String"), json!("7"));
        assert_eq!(display_type("LowCardinality(Nullable(String))"), "String");
        assert!(!is_integer("Interval"));
        assert_eq!(literal("it's \\"), "'it\\'s \\\\'");
    }
}
