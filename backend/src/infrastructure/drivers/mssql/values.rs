//! Valores de SQL Server → JSON para la tabla de resultados, con las mismas reglas que los demás motores:
//! DECIMAL/MONEY exactos y enteros > 2^53 como texto, fechas en ISO («2024-01-02 03:04:05.123»), GUID en
//! mayúsculas (como los muestra SQL Server) y binario como «(binario N B)».

use chrono::{DateTime, FixedOffset, NaiveDate, NaiveDateTime, NaiveTime, TimeDelta, Timelike};
use serde_json::{json, Value};
use tiberius::{Column, ColumnData, ColumnType, FromSql, Row};

use super::catalog::ident;
use crate::modules::query::cells::{float32, Cells};
use crate::modules::query::dtos::ColumnMeta;

/// `money` llega del cliente como decimal de 64 bits: desde este importe ya no caben sus cuatro decimales. El visor lo
/// pide como `decimal(19,4)`, que sí es exacto; en el editor se avisa.
const MONEY_EXACT_BELOW: f64 = 900_000_000_000.0;

pub fn inexact_money(row: &Row) -> Option<String> {
    row.cells()
        .find(|(c, data)| c.column_type() == ColumnType::Money && matches!(data, ColumnData::F64(Some(v)) if v.abs() >= MONEY_EXACT_BELOW))
        .map(|(c, _)| c.name().to_string())
}

const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;

pub fn columns_meta(columns: &[Column]) -> Vec<ColumnMeta> {
    columns.iter().map(|c| ColumnMeta { name: c.name().to_string(), data_type: type_label(c.column_type()).into() }).collect()
}

pub fn row_values(row: &Row, cells: &mut Cells) -> Vec<Value> {
    row.cells()
        .map(|(column, data)| match (column.column_type(), data) {
            (ColumnType::Money | ColumnType::Money4, ColumnData::F64(Some(v))) => Value::String(format!("{v:.4}")),
            _ => decode(data, cells),
        })
        .collect()
}

/// Nombre del tipo como en el explorador. Las columnas que admiten NULL llegan como tipo «n» (`intn`,
/// `floatn`…), sin el tamaño: se muestran con el nombre general.
pub fn type_label(t: ColumnType) -> &'static str {
    use ColumnType::*;
    match t {
        Null => "null",
        Bit | Bitn => "bit",
        Int1 => "tinyint",
        Int2 => "smallint",
        Int4 | Intn => "int",
        Int8 => "bigint",
        Float4 => "real",
        Float8 | Floatn => "float",
        Money => "money",
        Money4 => "smallmoney",
        Datetime4 => "smalldatetime",
        Datetime | Datetimen => "datetime",
        Daten => "date",
        Timen => "time",
        Datetime2 => "datetime2",
        DatetimeOffsetn => "datetimeoffset",
        Decimaln => "decimal",
        Numericn => "numeric",
        Guid => "uniqueidentifier",
        BigVarChar => "varchar",
        BigChar => "char",
        NVarchar => "nvarchar",
        NChar => "nchar",
        Text => "text",
        NText => "ntext",
        BigVarBin => "varbinary",
        BigBinary => "binary",
        Image => "image",
        Xml => "xml",
        Udt => "udt",
        SSVariant => "sql_variant",
    }
}

fn int(v: i64) -> Value {
    // `abs()` del entero más pequeño se desborda.
    if v.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() { json!(v) } else { Value::String(v.to_string()) }
}

fn float(v: f64) -> Value {
    if v.is_finite() { json!(v) } else { Value::String(v.to_string()) }
}

/// Lista del SELECT de una tabla: `*`, salvo que tenga `money`, que se pide como `decimal(19,4)` para no perder cifras.
pub fn select_list<'a>(columns: impl Iterator<Item = (&'a str, &'a str)> + Clone) -> String {
    if !columns.clone().any(|(_, ty)| ty.eq_ignore_ascii_case("money")) {
        return "*".into();
    }
    columns
        .map(|(name, ty)| {
            let q = ident(name);
            if ty.eq_ignore_ascii_case("money") { format!("CAST({q} AS decimal(19,4)) AS {q}") } else { q }
        })
        .collect::<Vec<_>>()
        .join(", ")
}

/// Decimales sin ceros finales: 120000000 ns → «12». Vacío si no hay.
fn fraction(nanos: u32) -> String {
    if nanos == 0 { String::new() } else { format!(".{}", format!("{nanos:09}").trim_end_matches('0')) }
}

fn time_text(t: NaiveTime) -> String {
    format!("{}{}", t.format("%H:%M:%S"), fraction(t.nanosecond()))
}

fn date_time_text(d: NaiveDateTime) -> String {
    format!("{} {}", d.date().format("%Y-%m-%d"), time_text(d.time()))
}

/// `datetime` guarda tercios de milisegundo (.123 → .1233333): se muestra en milisegundos, como SSMS.
fn legacy_date_time_text(d: NaiveDateTime) -> String {
    let rounded = d + TimeDelta::nanoseconds(500_000);
    let ms = rounded.nanosecond() / 1_000_000 * 1_000_000;
    date_time_text(rounded.with_nanosecond(ms).unwrap_or(rounded))
}

fn temporal<T: for<'a> FromSql<'a>>(data: &ColumnData<'static>, text: impl Fn(T) -> String) -> Value {
    match T::from_sql(data) {
        Ok(Some(v)) => Value::String(text(v)),
        _ => Value::Null,
    }
}

pub fn decode(data: &ColumnData<'static>, cells: &mut Cells) -> Value {
    use ColumnData as D;
    match data {
        D::U8(v) => v.map(|v| json!(v)).unwrap_or(Value::Null),
        D::I16(v) => v.map(|v| json!(v)).unwrap_or(Value::Null),
        D::I32(v) => v.map(|v| json!(v)).unwrap_or(Value::Null),
        D::I64(v) => v.map(int).unwrap_or(Value::Null),
        D::F32(v) => v.map(|v| float(float32(v))).unwrap_or(Value::Null),
        D::F64(v) => v.map(float).unwrap_or(Value::Null),
        D::Bit(v) => v.map(Value::Bool).unwrap_or(Value::Null),
        D::String(v) => v.as_ref().map(|s| cells.text(s.to_string())).unwrap_or(Value::Null),
        D::Guid(v) => v.map(|g| Value::String(g.to_string().to_uppercase())).unwrap_or(Value::Null),
        D::Binary(v) => v.as_ref().map(|b| cells.binary(b)).unwrap_or(Value::Null),
        D::Numeric(v) => v.map(|n| Value::String(n.to_string())).unwrap_or(Value::Null),
        D::Xml(v) => v.as_ref().map(|x| cells.text(x.to_string())).unwrap_or(Value::Null),
        D::DateTime(_) => temporal(data, legacy_date_time_text),
        D::SmallDateTime(_) | D::DateTime2(_) => temporal(data, date_time_text),
        D::Date(_) => temporal(data, |d: NaiveDate| d.format("%Y-%m-%d").to_string()),
        D::Time(_) => temporal(data, time_text),
        D::DateTimeOffset(_) => temporal(data, |d: DateTime<FixedOffset>| format!("{}{}", date_time_text(d.naive_local()), d.format("%:z"))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enteros_en_los_extremos() {
        assert_eq!(int(i64::MIN), Value::String("-9223372036854775808".into()));
        assert_eq!(int(-MAX_SAFE_INT), json!(-MAX_SAFE_INT));
    }

    #[test]
    fn formatea_fechas_y_numeros() {
        let d = NaiveDate::from_ymd_opt(2024, 2, 3).unwrap().and_hms_nano_opt(4, 5, 6, 120_000_000).unwrap();
        assert_eq!(date_time_text(d), "2024-02-03 04:05:06.12");
        assert_eq!(time_text(NaiveTime::from_hms_opt(23, 0, 1).unwrap()), "23:00:01");
        let legacy = NaiveDate::from_ymd_opt(2024, 1, 2).unwrap().and_hms_nano_opt(3, 4, 5, 123_333_333).unwrap();
        assert_eq!(legacy_date_time_text(legacy), "2024-01-02 03:04:05.123");
        let carry = NaiveDate::from_ymd_opt(2024, 1, 2).unwrap().and_hms_nano_opt(23, 59, 59, 999_666_667).unwrap();
        assert_eq!(legacy_date_time_text(carry), "2024-01-03 00:00:00");
        assert_eq!(int(MAX_SAFE_INT + 1), Value::String("9007199254740992".into()));
        assert_eq!(select_list([("id", "int"), ("n]", "money")].into_iter()), "[id], CAST([n]]] AS decimal(19,4)) AS [n]]]");
        assert_eq!(select_list([("id", "int"), ("m", "smallmoney")].into_iter()), "*");
        let tz = FixedOffset::east_opt(2 * 3600).unwrap();
        let offset = d.and_local_timezone(tz).unwrap();
        assert_eq!(decode(&ColumnData::DateTimeOffset(None), &mut Cells::shown()), Value::Null);
        assert_eq!(format!("{}{}", date_time_text(offset.naive_local()), offset.format("%:z")), "2024-02-03 04:05:06.12+02:00");
    }
}
