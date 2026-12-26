//! Valores y tipos de Firebird → JSON y nombres de tipo como los escribe Firebird.
//! Hay dos numeraciones: la del protocolo (SQLDA, `ColumnDesc.sql_type`) y la del catálogo (`RDB$FIELD_TYPE`).

use rsfbclient::{Column, ColumnDesc, SqlType};
use serde_json::{json, Value};
use crate::modules::query::cells::{float32, Cells};

const MAX_SAFE_INT: i128 = 9_007_199_254_740_991;

fn int(i: i128) -> Value {
    if i.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() {
        json!(i as i64)
    } else {
        Value::String(i.to_string())
    }
}

pub fn to_json(col: Column, cells: &mut Cells) -> Value {
    match col.value {
        SqlType::Null => Value::Null,
        SqlType::Boolean(b) => json!(b),
        SqlType::Integer(i) => int(i as i128),
        SqlType::Int128(i) => int(i),
        // FLOAT (482) es de 32 bits.
        SqlType::Floating(f) if f.is_finite() && col.raw_type & !1 == 482 => json!(float32(f as f32)),
        SqlType::Floating(f) if f.is_finite() => json!(f),
        SqlType::Floating(f) => Value::String(f.to_string()),
        // Texto para no perder precisión (igual que NUMERIC en PostgreSQL).
        SqlType::Decimal(d) => Value::String(d.to_string()),
        SqlType::Timestamp(t) => Value::String(match col.raw_type & !1 {
            570 => t.format("%Y-%m-%d").to_string(),
            560 => t.format("%H:%M:%S%.f").to_string(),
            _ => t.format("%Y-%m-%d %H:%M:%S%.f").to_string(),
        }),
        SqlType::Text(s) | SqlType::TextBlob(s) => cells.text(s),
        SqlType::Binary(b) | SqlType::Octets(b) => cells.binary(&b),
        SqlType::Array(_) => Value::String("(array)".into()),
    }
}

/// Precisión y escala como NUMERIC(p,s) o DECIMAL(p,s); `sub_type` 1 = NUMERIC, 2 = DECIMAL, 0 = entero.
fn exact(base: &str, sub_type: i16, precision: Option<i16>, scale: i16) -> String {
    if sub_type == 0 && scale == 0 {
        return base.into();
    }
    let kind = if sub_type == 2 { "decimal" } else { "numeric" };
    match precision.filter(|p| *p > 0) {
        Some(p) => format!("{kind}({p},{})", -scale),
        None => format!("{kind}(?,{})", -scale),
    }
}

/// Tipo de una columna de resultado (numeración del protocolo).
pub fn result_type(c: &ColumnDesc) -> String {
    let octets = c.sub_type == 1;
    match c.sql_type & !1 {
        448 if octets => format!("varbinary({})", c.length),
        448 => "varchar".into(),
        452 if octets => format!("binary({})", c.length),
        452 => "char".into(),
        480 => "double precision".into(),
        482 => "float".into(),
        496 => exact("integer", c.sub_type, None, c.scale),
        500 => exact("smallint", c.sub_type, None, c.scale),
        580 => exact("bigint", c.sub_type, None, c.scale),
        32752 => exact("int128", c.sub_type, None, c.scale),
        510 => "timestamp".into(),
        520 if c.sub_type == 1 => "blob sub_type text".into(),
        520 => "blob".into(),
        540 => "array".into(),
        560 => "time".into(),
        570 => "date".into(),
        32754 | 32758 => "timestamp with time zone".into(),
        32756 | 32750 => "time with time zone".into(),
        32760 => "decfloat(16)".into(),
        32762 => "decfloat(34)".into(),
        32764 => "boolean".into(),
        32766 => "null".into(),
        other => format!("tipo {other}"),
    }
}

/// Columnas de `RDB$FIELDS` que describen un tipo del catálogo.
pub struct FieldType {
    pub field_type: i16,
    pub sub_type: i16,
    pub length: i16,
    pub char_length: Option<i16>,
    pub precision: Option<i16>,
    pub scale: i16,
}

/// Tipo de una columna del catálogo (numeración de `RDB$FIELD_TYPE`).
pub fn catalog_type(f: &FieldType) -> String {
    let chars = f.char_length.unwrap_or(f.length);
    match f.field_type {
        7 => exact("smallint", f.sub_type, f.precision, f.scale),
        8 => exact("integer", f.sub_type, f.precision, f.scale),
        16 => exact("bigint", f.sub_type, f.precision, f.scale),
        26 => exact("int128", f.sub_type, f.precision, f.scale),
        10 => "float".into(),
        27 => "double precision".into(),
        12 => "date".into(),
        13 => "time".into(),
        35 => "timestamp".into(),
        28 => "time with time zone".into(),
        29 => "timestamp with time zone".into(),
        14 => format!("char({chars})"),
        37 => format!("varchar({chars})"),
        23 => "boolean".into(),
        24 => "decfloat(16)".into(),
        25 => "decfloat(34)".into(),
        261 if f.sub_type == 1 => "blob sub_type text".into(),
        261 => "blob".into(),
        other => format!("tipo {other}"),
    }
}

/// Identificador entre comillas dobles (Firebird guarda en mayúsculas los nombres sin comillas).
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
    fn tipos_del_catalogo() {
        let f = |field_type, sub_type, precision, scale| FieldType { field_type, sub_type, length: 4, char_length: Some(20), precision, scale };
        assert_eq!(catalog_type(&f(8, 0, Some(0), 0)), "integer");
        assert_eq!(catalog_type(&f(16, 1, Some(12), -2)), "numeric(12,2)");
        assert_eq!(catalog_type(&f(8, 2, Some(9), -3)), "decimal(9,3)");
        assert_eq!(catalog_type(&f(37, 0, None, 0)), "varchar(20)");
        assert_eq!(catalog_type(&f(261, 1, None, 0)), "blob sub_type text");
    }

    #[test]
    fn fechas_segun_el_tipo() {
        let t = chrono::NaiveDate::from_ymd_opt(2026, 1, 15).unwrap().and_hms_opt(10, 30, 0).unwrap();
        let col = |raw| Column::new("x", raw, SqlType::Timestamp(t));
        let to_json = |c| super::to_json(c, &mut Cells::shown());
        assert_eq!(to_json(col(571)), json!("2026-01-15"));
        assert_eq!(to_json(col(560)), json!("10:30:00"));
        assert_eq!(to_json(col(510)), json!("2026-01-15 10:30:00"));
        assert_eq!(to_json(Column::new("x", 32752, SqlType::Int128(i128::MAX))), json!(i128::MAX.to_string()));
    }
}
