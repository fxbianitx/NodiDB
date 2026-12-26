//! Tipos menos comunes de PostgreSQL, escritos como los escribe el servidor (`columna::text`): compuestos, direcciones MAC,
//! búsqueda de texto, geometría, `pg_lsn`, identificadores internos y los de las extensiones más usadas.

use std::fmt::Write as _;

use serde_json::Value;
use tokio_postgres::types::{Kind, Type};

use super::{decode, Reader};
use crate::modules::query::cells::{as_binary, json_text, Cells};

pub fn text(ty: &Type, raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    Some(match *ty {
        Type::MACADDR | Type::MACADDR8 => raw.iter().map(|b| format!("{b:02x}")).collect::<Vec<_>>().join(":"),
        Type::TS_VECTOR => tsvector(&mut r)?,
        Type::TSQUERY => tsquery(&mut r)?,
        Type::POINT => point(&mut r)?,
        Type::LSEG => format!("[{}]", points(&mut r, 2)?),
        Type::BOX => points(&mut r, 2)?,
        Type::LINE => format!("{{{},{},{}}}", float(r.f64()?), float(r.f64()?), float(r.f64()?)),
        Type::CIRCLE => format!("<{},{}>", point(&mut r)?, float(r.f64()?)),
        Type::POLYGON => {
            let n = r.i32()?;
            format!("({})", points(&mut r, n)?)
        }
        Type::PATH => {
            let closed = r.u8()? != 0;
            let n = r.i32()?;
            let list = points(&mut r, n)?;
            if closed { format!("({list})") } else { format!("[{list}]") }
        }
        Type::PG_LSN => format!("{:X}/{:X}", r.i32()? as u32, r.i32()? as u32),
        Type::XID8 => (r.i64()? as u64).to_string(),
        Type::TID => format!("({},{})", r.i32()? as u32, r.u16()?),
        // Los `reg*` (regclass…) llegan solo con su número: el nombre lo sabe el servidor.
        Type::XID | Type::CID | Type::REGCLASS | Type::REGTYPE | Type::REGPROCEDURE | Type::REGOPER | Type::REGOPERATOR
        | Type::REGNAMESPACE | Type::REGROLE | Type::REGCONFIG | Type::REGDICTIONARY | Type::REGCOLLATION => (r.i32()? as u32).to_string(),
        Type::JSONPATH => after_version(raw)?,
        Type::RECORD => record(&mut r, &[])?,
        _ => match (ty.kind(), ty.name()) {
            (Kind::Composite(fields), _) => record(&mut r, &fields.iter().map(|f| f.type_().clone()).collect::<Vec<_>>())?,
            (_, "ltree" | "lquery" | "ltxtquery") => after_version(raw)?,
            (_, "hstore") => hstore(&mut r)?,
            (_, "vector") => vector(&mut r)?,
            // PostGIS escribe sus geometrías así, en hexadecimal.
            (_, "geometry" | "geography") => raw.iter().map(|b| format!("{b:02X}")).collect(),
            _ => return None,
        },
    })
}

/// Un byte con la versión del formato y, detrás, el texto.
fn after_version(raw: &[u8]) -> Option<String> {
    std::str::from_utf8(raw.get(1..)?).ok().map(str::to_string)
}

/// Decimal como lo escribe PostgreSQL: con exponente desde 1e15 y por debajo de 0,0001.
fn float(v: f64) -> String {
    if !v.is_finite() {
        return if v.is_nan() { "NaN" } else if v > 0.0 { "Infinity" } else { "-Infinity" }.into();
    }
    let sci = format!("{v:e}");
    let (mantissa, exp) = sci.split_once('e').unwrap_or((&sci, "0"));
    match exp.parse::<i32>().unwrap_or(0) {
        e if v != 0.0 && !(-4..15).contains(&e) => format!("{mantissa}e{}{:02}", if e < 0 { '-' } else { '+' }, e.abs()),
        _ => v.to_string(),
    }
}

fn point(r: &mut Reader<'_>) -> Option<String> {
    Some(format!("({},{})", float(r.f64()?), float(r.f64()?)))
}

fn points(r: &mut Reader<'_>, count: i32) -> Option<String> {
    Some((0..count).map(|_| point(r)).collect::<Option<Vec<_>>>()?.join(","))
}

/// Fila o tipo compuesto: `(1,"dos palabras",)`. Sin `types`, cada campo dice el número de su tipo.
fn record(r: &mut Reader<'_>, types: &[Type]) -> Option<String> {
    let count = r.i32()?;
    let mut out = Vec::new();
    for i in 0..usize::try_from(count).ok()? {
        let oid = r.i32()? as u32;
        out.push(match r.field()? {
            None => String::new(),
            Some(raw) => {
                let ty = types.get(i).cloned().or_else(|| Type::from_oid(oid)).unwrap_or(Type::UNKNOWN);
                quoted(&as_server(&ty, raw), "(),")
            }
        });
    }
    Some(format!("({})", out.join(",")))
}

/// Un valor dentro de un compuesto, como texto del servidor.
fn as_server(ty: &Type, raw: &[u8]) -> String {
    match ty.kind() {
        Kind::Array(elem) => array(elem, raw).unwrap_or_else(|| format!("({})", ty.name())),
        Kind::Domain(inner) => as_server(inner, raw),
        _ => match *ty {
            Type::BOOL => if raw == [1] { "t" } else { "f" }.into(),
            Type::JSON => String::from_utf8_lossy(raw).into_owned(),
            Type::JSONB => String::from_utf8_lossy(raw.get(1..).unwrap_or_default()).into_owned(),
            _ => match decode(ty, raw, &mut Cells::full()) {
                Value::String(s) => s,
                v => as_binary(&v).map_or_else(|| v.to_string(), |hex| format!("\\x{}", hex.to_lowercase())),
            },
        },
    }
}

fn array(elem: &Type, raw: &[u8]) -> Option<String> {
    let mut r = Reader(raw);
    let ndim = usize::try_from(r.i32()?).ok()?;
    r.take(8)?;
    let dims = (0..ndim)
        .map(|_| {
            let len = usize::try_from(r.i32()?).ok()?;
            r.i32()?;
            Some(len)
        })
        .collect::<Option<Vec<_>>>()?;
    if dims.is_empty() {
        return Some("{}".into());
    }
    level(elem, &dims, &mut r)
}

fn level(elem: &Type, dims: &[usize], r: &mut Reader<'_>) -> Option<String> {
    let (len, rest) = dims.split_first()?;
    let items = (0..*len)
        .map(|_| {
            if !rest.is_empty() {
                return level(elem, rest, r);
            }
            Some(match r.field()? {
                None => "NULL".into(),
                Some(raw) => {
                    let s = as_server(elem, raw);
                    if s.eq_ignore_ascii_case("null") { format!("\"{s}\"") } else { quoted_with(&s, "{},", '\\') }
                }
            })
        })
        .collect::<Option<Vec<_>>>()?;
    Some(format!("{{{}}}", items.join(",")))
}

/// Lista de la tabla de resultados (JSON) como la escribe PostgreSQL: `{1,NULL,"a b"}`.
pub fn array_text(value: &Value, elem: &str) -> String {
    let json = matches!(elem, "json" | "jsonb");
    let item = |v: &Value| match v {
        Value::Null => "NULL".to_string(),
        Value::Array(_) if !json => array_text(v, elem),
        Value::String(s) if !json => {
            // Un binario dentro de una lista viene como `0x…`.
            let s = if elem == "bytea" { s.replacen("0x", "\\x", 1) } else { s.clone() };
            if s.eq_ignore_ascii_case("null") { format!("\"{s}\"") } else { quoted_with(&s, "{},", '\\') }
        }
        other => quoted_with(&if json { json_text(other) } else { other.to_string() }, "{},", '\\'),
    };
    match value {
        Value::Array(items) => format!("{{{}}}", items.iter().map(item).collect::<Vec<_>>().join(",")),
        other => other.to_string(),
    }
}

/// Entre comillas solo si hace falta; dentro de un compuesto, las comillas y las barras se doblan.
fn quoted(s: &str, special: &str) -> String {
    quoted_with(s, special, '"')
}

fn quoted_with(s: &str, special: &str, quote_escape: char) -> String {
    if !s.is_empty() && !s.contains(|c: char| c.is_ascii_whitespace() || c == '\u{b}' || c == '"' || c == '\\' || special.contains(c)) {
        return s.to_string();
    }
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', &format!("{quote_escape}\"")))
}

fn lexeme(s: &str) -> String {
    format!("'{}'", s.replace('\\', "\\\\").replace('\'', "''"))
}

fn tsvector(r: &mut Reader<'_>) -> Option<String> {
    let count = r.i32()?;
    let mut words = Vec::new();
    for _ in 0..count {
        let mut word = lexeme(r.cstr()?);
        for i in 0..r.u16()? {
            let at = r.u16()?;
            let weight = ["", "C", "B", "A"][usize::from(at >> 14)];
            write!(word, "{}{}{weight}", if i == 0 { ':' } else { ',' }, at & 0x3FFF).ok()?;
        }
        words.push(word);
    }
    Some(words.join(" "))
}

fn tsquery(r: &mut Reader<'_>) -> Option<String> {
    if r.i32()? == 0 {
        return Some(String::new());
    }
    tsquery_node(r, 0, false)
}

/// Cada operador va seguido de su lado derecho y luego del izquierdo. Los paréntesis, donde los pone PostgreSQL.
fn tsquery_node(r: &mut Reader<'_>, outer: u8, right_of_phrase: bool) -> Option<String> {
    if r.u8()? == 1 {
        let (weight, prefix) = (r.u8()?, r.u8()? != 0);
        let mut out = lexeme(r.cstr()?);
        if weight != 0 || prefix {
            out.push(':');
            out.push_str(if prefix { "*" } else { "" });
            out.extend([(8, 'A'), (4, 'B'), (2, 'C'), (1, 'D')].iter().filter(|(bit, _)| weight & bit != 0).map(|(_, c)| c));
        }
        return Some(out);
    }
    let op = r.u8()?;
    let (priority, sign) = match op {
        1 => (4, String::new()),
        2 => (2, "&".into()),
        3 => (1, "|".into()),
        4 => (3, match r.i16()? {
            1 => "<->".into(),
            n => format!("<{n}>"),
        }),
        _ => return None,
    };
    let body = if op == 1 {
        format!("!{}", tsquery_node(r, priority, false)?)
    } else {
        let right = tsquery_node(r, priority, op == 4)?;
        format!("{} {sign} {right}", tsquery_node(r, priority, false)?)
    };
    Some(if priority < outer || (op == 4 && right_of_phrase) { format!("( {body} )") } else { body })
}

fn hstore(r: &mut Reader<'_>) -> Option<String> {
    let quote = |raw: &[u8]| Some(format!("\"{}\"", std::str::from_utf8(raw).ok()?.replace('\\', "\\\\").replace('"', "\\\"")));
    let count = r.i32()?;
    let pairs = (0..count)
        .map(|_| {
            let key = quote(r.field()??)?;
            Some(format!("{key}=>{}", match r.field()? {
                None => "NULL".into(),
                Some(raw) => quote(raw)?,
            }))
        })
        .collect::<Option<Vec<_>>>()?;
    Some(pairs.join(", "))
}

/// pgvector: `[1,2.5,3]`.
fn vector(r: &mut Reader<'_>) -> Option<String> {
    let dims = r.u16()?;
    r.u16()?;
    let values = (0..dims).map(|_| Some(f32::from_bits(r.i32()? as u32).to_string())).collect::<Option<Vec<_>>>()?;
    Some(format!("[{}]", values.join(",")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decimales_como_postgres() {
        for (v, expected) in [(0.0, "0"), (1.5, "1.5"), (-3.0, "-3"), (1e14, "100000000000000"), (1e15, "1e+15"), (0.0001, "0.0001"), (1.5e-5, "1.5e-05"), (1e100, "1e+100")] {
            assert_eq!(float(v), expected);
        }
    }

    #[test]
    fn pgvector() {
        let mut raw = vec![0, 2, 0, 0];
        raw.extend_from_slice(&1f32.to_be_bytes());
        raw.extend_from_slice(&0.1f32.to_be_bytes());
        assert_eq!(vector(&mut Reader(&raw)).as_deref(), Some("[1,0.1]"));
        assert_eq!(vector(&mut Reader(&raw[..5])), None);
    }
}
