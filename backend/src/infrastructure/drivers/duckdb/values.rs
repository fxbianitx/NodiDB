//! Valores y tipos de DuckDB → JSON y nombres de tipo como los escribe DuckDB.

use crate::modules::shared::i18n::tr;
use crate::modules::query::cells::{float32, plain, Cells};

use ::duckdb::arrow::datatypes::{DataType, IntervalUnit};
use ::duckdb::types::{TimeUnit, Value as Dv};
use chrono::{DateTime, Duration, NaiveDate, NaiveTime};
use serde_json::{json, Map, Value};

const MAX_SAFE_INT: i128 = 9_007_199_254_740_991;

fn int(i: i128) -> Value {
    if i.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() {
        json!(i as i64)
    } else {
        Value::String(i.to_string())
    }
}

fn float(f: f64) -> Value {
    if f.is_finite() {
        json!(f)
    } else {
        Value::String(f.to_string())
    }
}

fn micros(unit: TimeUnit, v: i64) -> i64 {
    match unit {
        TimeUnit::Second => v.saturating_mul(1_000_000),
        TimeUnit::Millisecond => v.saturating_mul(1_000),
        TimeUnit::Microsecond => v,
        TimeUnit::Nanosecond => v / 1_000,
    }
}

/// Un valor dentro de una lista o estructura: el binario, ya como texto.
fn inner(v: Dv, cells: &mut Cells) -> Value {
    plain(&to_json(v, cells)).into_owned()
}

pub fn to_json(v: Dv, cells: &mut Cells) -> Value {
    match v {
        Dv::Null => Value::Null,
        Dv::Boolean(b) => json!(b),
        Dv::TinyInt(i) => json!(i),
        Dv::SmallInt(i) => json!(i),
        Dv::Int(i) => json!(i),
        Dv::BigInt(i) => int(i as i128),
        Dv::HugeInt(i) => int(i),
        Dv::UTinyInt(i) => json!(i),
        Dv::USmallInt(i) => json!(i),
        Dv::UInt(i) => json!(i),
        Dv::UBigInt(i) => int(i as i128),
        Dv::UHugeInt(i) => i128::try_from(i).map(int).unwrap_or_else(|_| Value::String(i.to_string())),
        Dv::Float(f) => float(float32(f)),
        Dv::Double(f) => float(f),
        // Texto para no perder precisión (igual que NUMERIC en PostgreSQL).
        Dv::Decimal(d) => Value::String(d.to_string()),
        Dv::Timestamp(unit, v) => Value::String(
            DateTime::from_timestamp_micros(micros(unit, v))
                .map(|t| t.naive_utc().format("%Y-%m-%d %H:%M:%S%.f").to_string())
                .unwrap_or_else(|| v.to_string()),
        ),
        Dv::Date32(days) => Value::String(
            NaiveDate::from_ymd_opt(1970, 1, 1)
                .and_then(|d| d.checked_add_signed(Duration::days(days as i64)))
                .map(|d| d.to_string())
                .unwrap_or_else(|| days.to_string()),
        ),
        Dv::Time64(unit, v) => {
            let us = micros(unit, v);
            let t = NaiveTime::from_num_seconds_from_midnight_opt((us / 1_000_000) as u32, ((us % 1_000_000) * 1_000) as u32);
            Value::String(t.map(|t| t.format("%H:%M:%S%.f").to_string()).unwrap_or_else(|| v.to_string()))
        }
        Dv::Interval { months, days, nanos } => Value::String(interval(months, days, nanos)),
        Dv::Text(s) | Dv::Enum(s) => cells.text(s),
        Dv::Blob(b) => cells.binary(&b),
        Dv::Geometry(b) => Value::String(tr!("driver.geometryB", count = b.len())),
        Dv::List(items) | Dv::Array(items) => Value::Array(items.into_iter().map(|v| inner(v, cells)).collect()),
        Dv::Struct(fields) => Value::Object(fields.iter().map(|(k, v)| (k.clone(), inner(v.clone(), cells))).collect::<Map<_, _>>()),
        Dv::Map(entries) => Value::Object(
            entries.iter().map(|(k, v)| (key_text(inner(k.clone(), cells)), inner(v.clone(), cells))).collect::<Map<_, _>>(),
        ),
        Dv::Union(inner) => to_json(*inner, cells),
        // El enum del crate es `non_exhaustive`: un tipo nuevo se muestra como texto.
        other => Value::String(format!("{other:?}")),
    }
}

/// Lista, estructura o mapa (JSON) como literal de DuckDB: `['a']`, `{'x': 1}`, `MAP {'k': 1}`.
pub fn nested_literal(v: &Value, data_type: &str) -> String {
    let text = |s: &str| format!("'{}'", s.replace('\'', "''"));
    match v {
        Value::Null => "NULL".into(),
        Value::String(s) => text(s),
        Value::Array(items) => {
            let elem = data_type.strip_suffix("[]").unwrap_or_default();
            format!("[{}]", items.iter().map(|i| nested_literal(i, elem)).collect::<Vec<_>>().join(", "))
        }
        Value::Object(fields) => {
            let list: Vec<String> = fields.iter().map(|(k, i)| format!("{}: {}", text(k), nested_literal(i, ""))).collect();
            format!("{}{{{}}}", if data_type == "map" { "MAP " } else { "" }, list.join(", "))
        }
        other => other.to_string(),
    }
}

fn key_text(v: Value) -> String {
    match v {
        Value::String(s) => s,
        other => other.to_string(),
    }
}

fn interval(months: i32, days: i32, nanos: i64) -> String {
    let mut parts = Vec::new();
    let (y, m) = (months / 12, months % 12);
    if y != 0 {
        parts.push(format!("{y} year{}", if y.abs() == 1 { "" } else { "s" }));
    }
    if m != 0 {
        parts.push(format!("{m} month{}", if m.abs() == 1 { "" } else { "s" }));
    }
    if days != 0 {
        parts.push(format!("{days} day{}", if days.abs() == 1 { "" } else { "s" }));
    }
    if nanos != 0 || parts.is_empty() {
        let s = nanos / 1_000_000_000;
        parts.push(format!("{:02}:{:02}:{:02}", s / 3600, (s / 60) % 60, s % 60));
    }
    parts.join(" ")
}

/// Nombre del tipo de una columna de resultado (DuckDB lo entrega como tipo de Arrow).
pub fn type_name(t: &DataType) -> String {
    match t {
        DataType::Boolean => "boolean".into(),
        DataType::Int8 => "tinyint".into(),
        DataType::Int16 => "smallint".into(),
        DataType::Int32 => "integer".into(),
        DataType::Int64 => "bigint".into(),
        DataType::UInt8 => "utinyint".into(),
        DataType::UInt16 => "usmallint".into(),
        DataType::UInt32 => "uinteger".into(),
        DataType::UInt64 => "ubigint".into(),
        DataType::Float16 | DataType::Float32 => "float".into(),
        DataType::Float64 => "double".into(),
        DataType::Decimal128(p, s) | DataType::Decimal256(p, s) => format!("decimal({p},{s})"),
        DataType::Utf8 | DataType::LargeUtf8 | DataType::Utf8View => "varchar".into(),
        DataType::Binary | DataType::LargeBinary | DataType::BinaryView | DataType::FixedSizeBinary(_) => "blob".into(),
        DataType::Date32 | DataType::Date64 => "date".into(),
        DataType::Time32(_) | DataType::Time64(_) => "time".into(),
        DataType::Timestamp(_, Some(_)) => "timestamp with time zone".into(),
        DataType::Timestamp(_, None) => "timestamp".into(),
        DataType::Interval(IntervalUnit::MonthDayNano | IntervalUnit::DayTime | IntervalUnit::YearMonth) => "interval".into(),
        DataType::Duration(_) => "interval".into(),
        DataType::List(f) | DataType::LargeList(f) | DataType::FixedSizeList(f, _) => format!("{}[]", type_name(f.data_type())),
        DataType::Struct(_) => "struct".into(),
        DataType::Map(_, _) => "map".into(),
        DataType::Union(_, _) => "union".into(),
        DataType::Dictionary(_, _) => "enum".into(),
        DataType::Null => "null".into(),
        other => format!("{other:?}").to_lowercase(),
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
