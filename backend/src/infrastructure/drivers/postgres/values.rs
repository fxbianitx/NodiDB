//! Valores de PostgreSQL → JSON para la tabla de resultados.
//! Se leen los bytes crudos de cada columna y se decodifican por tipo: así no falla ninguna columna,
//! y lo que no se sabe mostrar sale como «(tipo)».
//! Reglas: NUMERIC y enteros > 2^53 como texto (sin perder precisión), fechas en ISO, binario como «(binario N B)».

mod more;

pub use more::array_text;

use std::error::Error;
use std::fmt::Write as _;
use std::net::{Ipv4Addr, Ipv6Addr};

use chrono::{DateTime, NaiveDate, NaiveDateTime, NaiveTime, Utc};
use serde_json::{json, Value};
use tokio_postgres::types::{FromSql, Kind, Type};
use tokio_postgres::Row;

use crate::modules::query::cells::{float32, plain, Cells};
use crate::modules::query::dtos::ColumnMeta;

/// `bit(n)`: longitud en bits (i32) y los bits, del más alto al más bajo.
fn bits(raw: &[u8]) -> Option<String> {
    let len = usize::try_from(i32::from_be_bytes(raw.get(..4)?.try_into().ok()?)).ok()?;
    let bytes = raw.get(4..4 + len.div_ceil(8))?;
    Some((0..len).map(|i| if bytes[i / 8] >> (7 - i % 8) & 1 == 1 { '1' } else { '0' }).collect())
}

/// Bytes crudos de una columna (acepta cualquier tipo).
struct Raw<'a>(&'a [u8]);

impl<'a> FromSql<'a> for Raw<'a> {
    fn from_sql(_: &Type, raw: &'a [u8]) -> Result<Self, Box<dyn Error + Sync + Send>> {
        Ok(Raw(raw))
    }
    fn accepts(_: &Type) -> bool {
        true
    }
}

pub fn columns_meta(columns: &[tokio_postgres::Column]) -> Vec<ColumnMeta> {
    columns.iter().map(|c| ColumnMeta { name: c.name().to_string(), data_type: type_label(c.type_()) }).collect()
}

pub fn row_values(row: &Row, cells: &mut Cells) -> Vec<Value> {
    (0..row.len())
        .map(|i| match row.try_get::<_, Option<Raw>>(i) {
            Ok(Some(raw)) => decode(row.columns()[i].type_(), raw.0, cells),
            Ok(None) => Value::Null,
            Err(_) => Value::String(format!("({})", row.columns()[i].type_().name())),
        })
        .collect()
}

/// Nombre del tipo como lo escribe PostgreSQL (`integer`, `character varying`…), igual que el explorador.
pub fn type_label(ty: &Type) -> String {
    if let Kind::Array(elem) = ty.kind() {
        return format!("{}[]", type_label(elem));
    }
    match ty.name() {
        "int2" => "smallint",
        "int4" => "integer",
        "int8" => "bigint",
        "float4" => "real",
        "float8" => "double precision",
        "bool" => "boolean",
        "varchar" => "character varying",
        "bpchar" => "character",
        "timestamptz" => "timestamp with time zone",
        "timestamp" => "timestamp without time zone",
        "timetz" => "time with time zone",
        "time" => "time without time zone",
        other => other,
    }
    .to_string()
}

const MAX_SAFE_INT: i64 = 9_007_199_254_740_991;

fn int(v: i64) -> Value {
    // `abs()` del entero más pequeño se desborda.
    if v.unsigned_abs() <= MAX_SAFE_INT.unsigned_abs() { json!(v) } else { Value::String(v.to_string()) }
}

fn float(v: f64) -> Value {
    if v.is_finite() { json!(v) } else { Value::String(v.to_string()) }
}

fn decode(ty: &Type, raw: &[u8], cells: &mut Cells) -> Value {
    decode_known(ty, raw, cells).unwrap_or_else(|| fallback(ty, raw, cells))
}

fn decode_known(ty: &Type, raw: &[u8], cells: &mut Cells) -> Option<Value> {
    if let Some(infinite) = infinity(ty, raw) {
        return Some(Value::String(infinite.into()));
    }
    let v = match *ty {
        Type::BOOL => json!(bool::from_sql(ty, raw).ok()?),
        Type::INT2 => json!(i16::from_sql(ty, raw).ok()?),
        Type::INT4 => json!(i32::from_sql(ty, raw).ok()?),
        Type::INT8 => int(i64::from_sql(ty, raw).ok()?),
        Type::OID => json!(u32::from_sql(ty, raw).ok()?),
        Type::FLOAT4 => float(float32(f32::from_sql(ty, raw).ok()?)),
        Type::FLOAT8 => float(f64::from_sql(ty, raw).ok()?),
        Type::NUMERIC => Value::String(numeric(raw)?),
        Type::MONEY => {
            let cents = i64::from_sql(ty, raw).ok()?;
            Value::String(format!("{}{}.{:02}", if cents < 0 { "-" } else { "" }, (cents / 100).abs(), (cents % 100).abs()))
        }
        Type::CHAR => Value::String(((i8::from_sql(ty, raw).ok()? as u8) as char).to_string()),
        Type::TEXT | Type::VARCHAR | Type::BPCHAR | Type::NAME | Type::UNKNOWN | Type::XML | Type::REGPROC => {
            cells.text(String::from_utf8_lossy(raw))
        }
        // JSONB lleva delante un byte con su versión.
        Type::JSON => cells.json(std::str::from_utf8(raw).ok()?),
        Type::JSONB => cells.json(std::str::from_utf8(raw.get(1..)?).ok()?),
        Type::UUID => Value::String(uuid::Uuid::from_sql(ty, raw).ok()?.to_string()),
        Type::TIMESTAMP => Value::String(NaiveDateTime::from_sql(ty, raw).ok()?.format("%Y-%m-%d %H:%M:%S%.f").to_string()),
        Type::TIMESTAMPTZ => Value::String(DateTime::<Utc>::from_sql(ty, raw).ok()?.to_rfc3339_opts(chrono::SecondsFormat::AutoSi, true)),
        Type::DATE => Value::String(NaiveDate::from_sql(ty, raw).ok()?.format("%Y-%m-%d").to_string()),
        Type::TIME => Value::String(NaiveTime::from_sql(ty, raw).ok()?.format("%H:%M:%S%.f").to_string()),
        Type::TIMETZ => Value::String(timetz(raw)?),
        Type::INTERVAL => Value::String(interval(raw)?),
        Type::INET | Type::CIDR => Value::String(inet(raw)?),
        Type::BIT | Type::VARBIT => Value::String(bits(raw)?),
        Type::BYTEA => cells.binary(raw),
        _ => match ty.kind() {
            Kind::Array(elem) => array(elem, raw, cells)?,
            Kind::Range(elem) => Value::String(range(elem, &mut Reader(raw))?),
            Kind::Multirange(elem) => Value::String(multirange(elem, raw)?),
            Kind::Enum(_) => Value::String(String::from_utf8_lossy(raw).into_owned()),
            Kind::Domain(inner) => decode(inner, raw, cells),
            _ => cells.text(more::text(ty, raw)?),
        },
    };
    Some(v)
}

/// Tipos de extensiones cuyo formato binario es texto (citext, ltree…) se muestran tal cual.
fn fallback(ty: &Type, raw: &[u8], cells: &mut Cells) -> Value {
    match std::str::from_utf8(raw) {
        Ok(s) if !s.chars().any(|c| c.is_control() && c != '\n' && c != '\t') => cells.text(s),
        _ => Value::String(format!("({})", ty.name())),
    }
}

/// `infinity` y `-infinity` en fechas: el valor más alto y el más bajo de su entero.
fn infinity(ty: &Type, raw: &[u8]) -> Option<&'static str> {
    let bytes = match *ty {
        Type::DATE => 4,
        Type::TIMESTAMP | Type::TIMESTAMPTZ => 8,
        _ => return None,
    };
    let rest = raw.get(1..bytes)?;
    match raw[0] {
        0x7F if rest.iter().all(|b| *b == 0xFF) => Some("infinity"),
        0x80 if rest.iter().all(|b| *b == 0) => Some("-infinity"),
        _ => None,
    }
}

/// Rango como lo escribe PostgreSQL: `[1,10)`, `(,5]`, `empty`, `["2024-01-01 00:00:00",infinity)`.
fn range(elem: &Type, r: &mut Reader<'_>) -> Option<String> {
    let flags = r.u8()?;
    if flags & 0x01 != 0 {
        return Some("empty".into());
    }
    let mut bound = |infinite: u8| -> Option<String> {
        if flags & infinite != 0 {
            return Some(String::new());
        }
        let len = usize::try_from(r.i32()?).ok()?;
        let text = match decode_known(elem, r.take(len)?, &mut Cells::full())? {
            Value::String(s) => s,
            other => other.to_string(),
        };
        let quote = text.is_empty() || text.contains(|c: char| c.is_whitespace() || "\"\\,()[]".contains(c));
        Some(if quote { format!("\"{}\"", text.replace('\\', "\\\\").replace('"', "\"\"")) } else { text })
    };
    let (lower, upper) = (bound(0x08)?, bound(0x10)?);
    let (open, close) = (if flags & 0x02 != 0 { '[' } else { '(' }, if flags & 0x04 != 0 { ']' } else { ')' });
    Some(format!("{open}{lower},{upper}{close}"))
}

fn multirange(elem: &Type, raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let count = r.i32()?;
    let ranges = (0..count)
        .map(|_| {
            let len = usize::try_from(r.i32()?).ok()?;
            range(elem, &mut Reader(r.take(len)?))
        })
        .collect::<Option<Vec<_>>>()?;
    Some(format!("{{{}}}", ranges.join(",")))
}

struct Reader<'a>(&'a [u8]);

/// Texto con longitud delante (i32); `None` dentro si es NULL.
type Field<'a> = Option<&'a [u8]>;

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        if self.0.len() < n {
            return None;
        }
        let (head, tail) = self.0.split_at(n);
        self.0 = tail;
        Some(head)
    }
    fn i16(&mut self) -> Option<i16> {
        Some(i16::from_be_bytes(self.take(2)?.try_into().ok()?))
    }
    fn u16(&mut self) -> Option<u16> {
        Some(u16::from_be_bytes(self.take(2)?.try_into().ok()?))
    }
    fn i32(&mut self) -> Option<i32> {
        Some(i32::from_be_bytes(self.take(4)?.try_into().ok()?))
    }
    fn i64(&mut self) -> Option<i64> {
        Some(i64::from_be_bytes(self.take(8)?.try_into().ok()?))
    }
    fn u8(&mut self) -> Option<u8> {
        Some(self.take(1)?[0])
    }
    fn f64(&mut self) -> Option<f64> {
        Some(f64::from_be_bytes(self.take(8)?.try_into().ok()?))
    }
    fn field(&mut self) -> Option<Field<'a>> {
        match self.i32()? {
            -1 => Some(None),
            len => Some(Some(self.take(usize::try_from(len).ok()?)?)),
        }
    }
    /// Texto acabado en un byte a cero.
    fn cstr(&mut self) -> Option<&'a str> {
        let end = self.0.iter().position(|b| *b == 0)?;
        let text = std::str::from_utf8(self.take(end)?).ok()?;
        self.take(1)?;
        Some(text)
    }
}

/// NUMERIC binario (base 10000) → texto exacto.
fn numeric(raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let ndigits = r.i16()? as usize;
    let weight = r.i16()? as i32;
    let sign = r.u16()?;
    let dscale = r.u16()? as usize;
    let digits: Vec<i16> = (0..ndigits).map(|_| r.i16()).collect::<Option<_>>()?;
    match sign {
        0xC000 => return Some("NaN".into()),
        0xD000 => return Some("Infinity".into()),
        0xF000 => return Some("-Infinity".into()),
        _ => {}
    }
    let digit = |i: i32| if i >= 0 && (i as usize) < digits.len() { digits[i as usize] } else { 0 };
    let mut out = String::new();
    if sign == 0x4000 {
        out.push('-');
    }
    if weight < 0 {
        out.push('0');
    } else {
        for i in 0..=weight {
            if i == 0 {
                write!(out, "{}", digit(i)).ok()?;
            } else {
                write!(out, "{:04}", digit(i)).ok()?;
            }
        }
    }
    if dscale > 0 {
        let mut frac = String::new();
        let mut i = weight + 1;
        while frac.len() < dscale {
            write!(frac, "{:04}", digit(i)).ok()?;
            i += 1;
        }
        frac.truncate(dscale);
        out.push('.');
        out.push_str(&frac);
    }
    Some(out)
}

fn hms(micros: i64) -> String {
    let neg = micros < 0;
    let m = micros.unsigned_abs();
    let (h, rest) = (m / 3_600_000_000, m % 3_600_000_000);
    let (min, rest) = (rest / 60_000_000, rest % 60_000_000);
    let (s, us) = (rest / 1_000_000, rest % 1_000_000);
    let mut out = format!("{}{:02}:{:02}:{:02}", if neg { "-" } else { "" }, h, min, s);
    if us > 0 {
        out.push_str(format!(".{us:06}").trim_end_matches('0'));
    }
    out
}

fn interval(raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let micros = r.i64()?;
    let days = r.i32()?;
    let months = r.i32()?;
    let mut parts = Vec::new();
    let (years, mons) = (months / 12, months % 12);
    let unit = |n: i32, one: &str, many: &str| format!("{n} {}", if n.abs() == 1 { one } else { many });
    if years != 0 {
        parts.push(unit(years, "year", "years"));
    }
    if mons != 0 {
        parts.push(unit(mons, "mon", "mons"));
    }
    if days != 0 {
        parts.push(unit(days, "day", "days"));
    }
    if micros != 0 || parts.is_empty() {
        parts.push(hms(micros));
    }
    Some(parts.join(" "))
}

fn timetz(raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let micros = r.i64()?;
    // El desplazamiento viene en segundos al oeste de UTC.
    let offset = -r.i32()?;
    let (sign, abs) = if offset < 0 { ('-', -offset) } else { ('+', offset) };
    let mut out = format!("{}{}{:02}", hms(micros), sign, abs / 3600);
    if abs % 3600 != 0 {
        write!(out, ":{:02}", abs % 3600 / 60).ok()?;
    }
    Some(out)
}

fn inet(raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let family = r.u8()?;
    let bits = r.u8()?;
    let is_cidr = r.u8()? == 1;
    let len = r.u8()? as usize;
    let addr = r.take(len)?;
    let (text, max) = match family {
        2 => (Ipv4Addr::from(<[u8; 4]>::try_from(addr).ok()?).to_string(), 32),
        3 => (Ipv6Addr::from(<[u8; 16]>::try_from(addr).ok()?).to_string(), 128),
        _ => return None,
    };
    Some(if is_cidr || bits != max { format!("{text}/{bits}") } else { text })
}

/// Arrays de cualquier tipo (también multidimensionales).
fn array(elem: &Type, raw: &[u8], cells: &mut Cells) -> Option<Value> {
    let mut r = Reader(raw);
    let ndim = r.i32()? as usize;
    let _has_nulls = r.i32()?;
    let _elem_oid = r.i32()?;
    if ndim == 0 {
        return Some(json!([]));
    }
    let dims: Vec<usize> = (0..ndim)
        .map(|_| {
            let len = r.i32()?;
            r.i32()?; // límite inferior
            Some(len.max(0) as usize)
        })
        .collect::<Option<_>>()?;
    let total: usize = dims.iter().product();
    let mut items = Vec::with_capacity(total);
    for _ in 0..total {
        let len = r.i32()?;
        items.push(if len < 0 { Value::Null } else { plain(&decode(elem, r.take(len as usize)?, cells)).into_owned() });
    }
    Some(nest(&dims, &mut items.into_iter()))
}

fn nest(dims: &[usize], items: &mut impl Iterator<Item = Value>) -> Value {
    match dims {
        [] => Value::Null,
        [n] => Value::Array(items.take(*n).collect()),
        [n, rest @ ..] => Value::Array((0..*n).map(|_| nest(rest, items)).collect()),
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

    fn num(ndigits: i16, weight: i16, sign: u16, dscale: u16, digits: &[i16]) -> Vec<u8> {
        let mut v = Vec::new();
        for x in [ndigits.to_be_bytes(), weight.to_be_bytes(), sign.to_be_bytes(), dscale.to_be_bytes()] {
            v.extend_from_slice(&x);
        }
        for d in digits {
            v.extend_from_slice(&d.to_be_bytes());
        }
        v
    }

    #[test]
    fn numeric_exacto() {
        // 12345.67 = [1, 2345, 6700], peso 1
        assert_eq!(numeric(&num(3, 1, 0, 2, &[1, 2345, 6700])).unwrap(), "12345.67");
        // -0.0012 = [12], peso -1
        assert_eq!(numeric(&num(1, -1, 0x4000, 4, &[12])).unwrap(), "-0.0012");
        assert_eq!(numeric(&num(0, 0, 0, 2, &[])).unwrap(), "0.00");
    }

    #[test]
    fn intervalo_legible() {
        let mut v = Vec::new();
        v.extend_from_slice(&(3_600_000_000i64 * 4 + 5_000_000).to_be_bytes());
        v.extend_from_slice(&3i32.to_be_bytes());
        v.extend_from_slice(&14i32.to_be_bytes());
        assert_eq!(interval(&v).unwrap(), "1 year 2 mons 3 days 04:00:05");
    }

    #[test]
    fn rangos_e_infinito() {
        let show = |ty: &Type, raw: &[u8]| decode(ty, raw, &mut Cells::shown());
        let ints = |flags: u8, bounds: &[i32]| {
            let mut v = vec![flags];
            for b in bounds {
                v.extend_from_slice(&4i32.to_be_bytes());
                v.extend_from_slice(&b.to_be_bytes());
            }
            v
        };
        assert_eq!(show(&Type::INT4_RANGE, &ints(0x02, &[1, 10])), json!("[1,10)"));
        assert_eq!(show(&Type::INT4_RANGE, &ints(0x08 | 0x04, &[5])), json!("(,5]"));
        assert_eq!(show(&Type::INT4_RANGE, &[0x01]), json!("empty"));
        let one = ints(0x02, &[1, 3]);
        let mut multi = 1i32.to_be_bytes().to_vec();
        multi.extend_from_slice(&(one.len() as i32).to_be_bytes());
        multi.extend_from_slice(&one);
        assert_eq!(show(&Type::INT4MULTI_RANGE, &multi), json!("{[1,3)}"));
        let mut ts = vec![0x02];
        for v in [0i64, i64::MAX] {
            ts.extend_from_slice(&8i32.to_be_bytes());
            ts.extend_from_slice(&v.to_be_bytes());
        }
        assert_eq!(show(&Type::TS_RANGE, &ts), json!("[\"2000-01-01 00:00:00\",infinity)"));
        assert_eq!(show(&Type::DATE, &i32::MIN.to_be_bytes()), json!("-infinity"));
        assert_eq!(show(&Type::TIMESTAMPTZ, &i64::MAX.to_be_bytes()), json!("infinity"));
        assert_eq!(show(&Type::DATE, &0i32.to_be_bytes()), json!("2000-01-01"));
    }

    #[test]
    fn bits_como_texto() {
        assert_eq!(super::bits(&[0, 0, 0, 10, 0b1010_1010, 0b0100_0000]).as_deref(), Some("1010101001"));
        assert_eq!(super::bits(&[0, 0, 0, 0]).as_deref(), Some(""));
        assert!(super::bits(&[0, 0, 0, 9, 1]).is_none());
    }
}
