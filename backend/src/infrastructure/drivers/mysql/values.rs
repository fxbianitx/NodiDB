//! Valores de MySQL → JSON para la tabla de resultados, con las mismas reglas que PostgreSQL:
//! DECIMAL y enteros > 2^53 como texto (sin perder precisión), fechas tal cual en ISO, JSON como JSON y
//! binario como «(binario N B)».
//!
//! Con el protocolo de texto (editor SQL) todo llega como bytes y se decodifica por el tipo de la columna;
//! con el binario (visor de tabla, consultas con parámetros) llegan ya tipados.

use mysql_async::consts::{ColumnFlags, ColumnType};
use mysql_async::{Column, Row, Value as My};
use serde_json::{json, Value};

use crate::modules::query::cells::{float32, Cells};
use crate::modules::query::dtos::ColumnMeta;

/// Juego de caracteres «binary»: columnas BLOB/BINARY/VARBINARY.
const BINARY_CHARSET: u16 = 63;
const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;

pub fn columns_meta(columns: &[Column]) -> Vec<ColumnMeta> {
    columns.iter().map(|c| ColumnMeta { name: c.name_str().into_owned(), data_type: type_label(c) }).collect()
}

pub fn row_values(row: &Row, cells: &mut Cells) -> Vec<Value> {
    let columns = row.columns_ref();
    (0..row.len())
        .map(|i| match row.as_ref(i) {
            Some(v) => decode(&columns[i], v, cells),
            None => Value::Null,
        })
        .collect()
}

fn is_binary(c: &Column) -> bool {
    c.character_set() == BINARY_CHARSET
}

/// Nombre del tipo, en minúsculas como en el explorador (`int unsigned`, `varchar`, `decimal`…).
pub fn type_label(c: &Column) -> String {
    use ColumnType::*;
    let unsigned = c.flags().contains(ColumnFlags::UNSIGNED_FLAG);
    let base = match c.column_type() {
        MYSQL_TYPE_TINY => "tinyint",
        MYSQL_TYPE_SHORT => "smallint",
        MYSQL_TYPE_INT24 => "mediumint",
        MYSQL_TYPE_LONG => "int",
        MYSQL_TYPE_LONGLONG => "bigint",
        MYSQL_TYPE_FLOAT => "float",
        MYSQL_TYPE_DOUBLE => "double",
        MYSQL_TYPE_DECIMAL | MYSQL_TYPE_NEWDECIMAL => "decimal",
        MYSQL_TYPE_BIT => "bit",
        MYSQL_TYPE_YEAR => "year",
        MYSQL_TYPE_DATE | MYSQL_TYPE_NEWDATE => "date",
        MYSQL_TYPE_TIME | MYSQL_TYPE_TIME2 => "time",
        MYSQL_TYPE_DATETIME | MYSQL_TYPE_DATETIME2 => "datetime",
        MYSQL_TYPE_TIMESTAMP | MYSQL_TYPE_TIMESTAMP2 => "timestamp",
        MYSQL_TYPE_JSON => "json",
        MYSQL_TYPE_GEOMETRY => "geometry",
        MYSQL_TYPE_VECTOR => "vector",
        MYSQL_TYPE_NULL => "null",
        _ if c.flags().contains(ColumnFlags::ENUM_FLAG) => "enum",
        _ if c.flags().contains(ColumnFlags::SET_FLAG) => "set",
        MYSQL_TYPE_ENUM => "enum",
        MYSQL_TYPE_SET => "set",
        MYSQL_TYPE_TINY_BLOB | MYSQL_TYPE_MEDIUM_BLOB | MYSQL_TYPE_LONG_BLOB | MYSQL_TYPE_BLOB => {
            if is_binary(c) { "blob" } else { "text" }
        }
        MYSQL_TYPE_STRING => {
            if is_binary(c) { "binary" } else { "char" }
        }
        MYSQL_TYPE_VAR_STRING | MYSQL_TYPE_VARCHAR => {
            if is_binary(c) { "varbinary" } else { "varchar" }
        }
        _ => "unknown",
    };
    let numeric = matches!(base, "tinyint" | "smallint" | "mediumint" | "int" | "bigint" | "float" | "double" | "decimal");
    if unsigned && numeric { format!("{base} unsigned") } else { base.to_string() }
}

fn int(v: i64) -> Value {
    // `abs()` del entero más pequeño se desborda.
    if v.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() { json!(v) } else { Value::String(v.to_string()) }
}

fn uint(v: u64) -> Value {
    if v <= MAX_SAFE_INT as u64 { json!(v) } else { Value::String(v.to_string()) }
}

fn float(v: f64) -> Value {
    if v.is_finite() { json!(v) } else { Value::String(v.to_string()) }
}

pub fn decode(c: &Column, v: &My, cells: &mut Cells) -> Value {
    match v {
        My::NULL => Value::Null,
        My::Int(i) => int(*i),
        My::UInt(u) => uint(*u),
        My::Float(f) => float(float32(*f)),
        My::Double(d) => float(*d),
        My::Date(y, mo, d, h, mi, s, us) => Value::String(date(c, *y, *mo, *d, *h, *mi, *s, *us)),
        My::Time(neg, days, h, mi, s, us) => Value::String(time(*neg, *days, *h, *mi, *s, *us)),
        My::Bytes(b) => bytes(c, b, cells),
    }
}

/// Bytes del protocolo de texto (o DECIMAL/JSON/BIT/cadenas del binario) según el tipo de la columna.
fn bytes(c: &Column, b: &[u8], cells: &mut Cells) -> Value {
    use ColumnType::*;
    let text = || String::from_utf8_lossy(b).into_owned();
    let unsigned = c.flags().contains(ColumnFlags::UNSIGNED_FLAG);
    match c.column_type() {
        MYSQL_TYPE_TINY | MYSQL_TYPE_SHORT | MYSQL_TYPE_INT24 | MYSQL_TYPE_LONG | MYSQL_TYPE_LONGLONG | MYSQL_TYPE_YEAR => {
            let s = text();
            let parsed = if unsigned { s.parse::<u64>().ok().map(uint) } else { s.parse::<i64>().ok().map(int) };
            parsed.unwrap_or(Value::String(s))
        }
        MYSQL_TYPE_FLOAT | MYSQL_TYPE_DOUBLE => {
            let s = text();
            s.parse::<f64>().ok().map(float).unwrap_or(Value::String(s))
        }
        MYSQL_TYPE_DECIMAL | MYSQL_TYPE_NEWDECIMAL => Value::String(text()),
        MYSQL_TYPE_JSON => cells.json(&text()),
        // BIT(n): entero sin signo, big-endian.
        MYSQL_TYPE_BIT => uint(b.iter().fold(0u64, |acc, x| (acc << 8) | *x as u64)),
        MYSQL_TYPE_GEOMETRY | MYSQL_TYPE_VECTOR if cells.is_full() => cells.binary(b),
        MYSQL_TYPE_GEOMETRY => Value::String(format!("(geometry {} B)", b.len())),
        MYSQL_TYPE_VECTOR => Value::String(format!("(vector {} B)", b.len())),
        _ if is_binary(c) && !is_temporal(c) => cells.binary(b),
        _ => cells.text(text()),
    }
}

fn is_temporal(c: &Column) -> bool {
    use ColumnType::*;
    matches!(
        c.column_type(),
        MYSQL_TYPE_DATE
            | MYSQL_TYPE_NEWDATE
            | MYSQL_TYPE_TIME
            | MYSQL_TYPE_TIME2
            | MYSQL_TYPE_DATETIME
            | MYSQL_TYPE_DATETIME2
            | MYSQL_TYPE_TIMESTAMP
            | MYSQL_TYPE_TIMESTAMP2
    )
}

#[allow(clippy::too_many_arguments)]
fn date(c: &Column, y: u16, mo: u8, d: u8, h: u8, mi: u8, s: u8, us: u32) -> String {
    use ColumnType::*;
    if matches!(c.column_type(), MYSQL_TYPE_DATE | MYSQL_TYPE_NEWDATE) {
        return format!("{y:04}-{mo:02}-{d:02}");
    }
    let base = format!("{y:04}-{mo:02}-{d:02} {h:02}:{mi:02}:{s:02}");
    if us > 0 { format!("{base}.{}", fraction(us)) } else { base }
}

/// TIME admite horas > 24 y negativos («-38:15:00»).
fn time(neg: bool, days: u32, h: u8, mi: u8, s: u8, us: u32) -> String {
    let hours = days * 24 + h as u32;
    let base = format!("{}{hours:02}:{mi:02}:{s:02}", if neg { "-" } else { "" });
    if us > 0 { format!("{base}.{}", fraction(us)) } else { base }
}

/// Microsegundos sin ceros finales: 120000 → «12».
fn fraction(us: u32) -> String {
    format!("{us:06}").trim_end_matches('0').to_string()
}

#[cfg(test)]
mod tests {
    use super::{fraction, time};

    #[test]
    fn formatea_horas_y_fracciones() {
        assert_eq!(fraction(120_000), "12");
        assert_eq!(time(false, 1, 2, 3, 4, 0), "26:03:04");
        assert_eq!(time(true, 0, 5, 0, 0, 500_000), "-05:00:00.5");
    }
}
