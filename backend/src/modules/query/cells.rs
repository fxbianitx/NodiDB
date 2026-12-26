//! Cómo se entrega cada celda, igual en todos los motores.
//! - En pantalla (`Cells::shown`): el binario sale como «(binario N B)» y, si el resultado pesa demasiado, los textos
//!   grandes se recortan con una marca al final (sin tope, 1.000 celdas de 2 MB ocupaban 7 GB).
//! - Al exportar (`Cells::full`): todo entero. El binario va marcado para que cada formato lo escriba a su manera.

use std::borrow::Cow;

use serde_json::{json, Value};

use crate::modules::shared::i18n::tr;

/// Un texto hasta este tamaño (en bytes) nunca se recorta; uno recortado conserva este comienzo.
const SMALL: usize = 10_000;
/// Lo que pueden sumar los textos grandes de un resultado antes de empezar a recortarlos.
const BUDGET: usize = 64 * 1024 * 1024;
/// Separador invisible tras los puntos suspensivos: así la interfaz reconoce un valor recortado (`isClipped`).
const CLIP_MARK: char = '\u{2063}';
/// Clave de un binario completo: `{ "\0binary": "<hex>" }`. Ningún JSON de una base puede llevarla (`\0` no se admite).
const BINARY_KEY: &str = "\0binary";

pub struct Cells {
    full: bool,
    left: usize,
}

impl Cells {
    pub fn shown() -> Self {
        Self { full: false, left: BUDGET }
    }

    pub fn full() -> Self {
        Self { full: true, left: 0 }
    }

    pub fn is_full(&self) -> bool {
        self.full
    }

    pub fn text(&mut self, s: impl Into<String>) -> Value {
        let s = s.into();
        if self.full || s.len() <= SMALL {
            return Value::String(s);
        }
        if s.len() <= self.left {
            self.left -= s.len();
            return Value::String(s);
        }
        let end = (0..=SMALL).rev().find(|i| s.is_char_boundary(*i)).unwrap_or(0);
        Value::String(format!("{}…{CLIP_MARK}[{}]", &s[..end], tr!("driver.clippedCell", size = size_text(s.len()))))
    }

    pub fn binary(&mut self, bytes: &[u8]) -> Value {
        if self.full { json!({ BINARY_KEY: hex(bytes) }) } else { Value::String(binary_label(bytes.len())) }
    }

    /// JSON como valor; si lleva números que se redondearían al leerlos, como texto tal cual vino.
    pub fn json(&mut self, raw: &str) -> Value {
        if (!self.full && raw.len() > SMALL && raw.len() > self.left) || rounds(raw, self.full) {
            return self.text(raw);
        }
        match serde_json::from_str(raw) {
            Ok(v) => {
                if raw.len() > SMALL {
                    self.left = self.left.saturating_sub(raw.len());
                }
                v
            }
            Err(_) => self.text(raw),
        }
    }
}

pub fn binary_label(size: usize) -> String {
    tr!("driver.binaryCell", size = size)
}

/// Hexadecimal de un binario completo, o `None` si la celda es otra cosa.
pub fn as_binary(v: &Value) -> Option<&str> {
    v.as_object().filter(|o| o.len() == 1)?.get(BINARY_KEY)?.as_str()
}

/// El valor para formatos de texto: el binario como `0x…`.
pub fn plain(v: &Value) -> Cow<'_, Value> {
    match as_binary(v) {
        Some(hex) => Cow::Owned(Value::String(format!("0x{hex}"))),
        None => Cow::Borrowed(v),
    }
}

/// Una celda de `Cells::json` de vuelta a JSON. Un texto es el valor `"texto"`, salvo que sea el JSON que se dejó tal cual
/// por llevar números que se redondearían.
pub fn json_text(v: &Value) -> String {
    match v {
        Value::String(s) if rounds(s, true) && serde_json::from_str::<serde::de::IgnoredAny>(s).is_ok() => s.clone(),
        other => other.to_string(),
    }
}

/// Decimal de 32 bits con las cifras que tiene de verdad (0.1, no 0.10000000149011612).
pub fn float32(v: f32) -> f64 {
    v.to_string().parse().unwrap_or(v as f64)
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(DIGITS[(b >> 4) as usize] as char);
        out.push(DIGITS[(b & 15) as usize] as char);
    }
    out
}

fn size_text(bytes: usize) -> String {
    if bytes < 1024 * 1024 { format!("{} KB", bytes / 1024) } else { format!("{:.1} MB", bytes as f64 / 1024.0 / 1024.0) }
}

/// ¿Hay algún número que cambie al pasarlo a `f64` (lo que usa JavaScript)? `exact_ints`: los enteros de 64 bits se
/// conservan (al exportar no pasan por JavaScript).
fn rounds(raw: &str, exact_ints: bool) -> bool {
    let b = raw.as_bytes();
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'"' => {
                i += 1;
                while i < b.len() && b[i] != b'"' {
                    i += if b[i] == b'\\' { 2 } else { 1 };
                }
                i += 1;
            }
            b'-' | b'0'..=b'9' => {
                let start = i;
                while i < b.len() && matches!(b[i], b'0'..=b'9' | b'-' | b'+' | b'.' | b'e' | b'E') {
                    i += 1;
                }
                let token = &raw[start..i];
                // Con 15 cifras o menos nunca se pierde nada.
                if token.len() > 15 && !(exact_ints && (token.parse::<i64>().is_ok() || token.parse::<u64>().is_ok())) {
                    let same = token.parse::<f64>().is_ok_and(|f| digits(&format!("{f:e}")) == digits(token));
                    if !same {
                        return true;
                    }
                }
            }
            _ => i += 1,
        }
    }
    false
}

/// (negativo, cifras significativas, exponente): dos escrituras del mismo número dan lo mismo.
fn digits(number: &str) -> (bool, String, i64) {
    let lower = number.to_ascii_lowercase();
    let (mantissa, exp) = lower.split_once('e').unwrap_or((&lower, "0"));
    let (int, frac) = mantissa.trim_start_matches(['-', '+']).split_once('.').unwrap_or((mantissa.trim_start_matches(['-', '+']), ""));
    let all = format!("{int}{frac}");
    let significant = all.trim_start_matches('0');
    if significant.is_empty() {
        return (false, String::new(), 0);
    }
    let point = exp.parse::<i64>().unwrap_or(0) + int.len() as i64 - (all.len() - significant.len()) as i64;
    (mantissa.starts_with('-'), significant.trim_end_matches('0').to_string(), point)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_de_vuelta_a_texto() {
        for raw in [r#"{"a":1}"#, r#""hola""#, r#""123""#, "123", "null", "[0.12345678901234567891]", r#""{\"a\":1}""#] {
            assert_eq!(json_text(&Cells::full().json(raw)), raw);
        }
    }

    #[test]
    fn json_con_numeros_grandes_no_se_redondea() {
        let mut c = Cells::shown();
        assert_eq!(c.json(r#"{"a": 1, "b": 0.1, "c": "9007199254740993"}"#), json!({ "a": 1, "b": 0.1, "c": "9007199254740993" }));
        for raw in [r#"{"a": 9007199254740993}"#, "[12345678901234567890]", "[1, 0.12345678901234567891]", r#"{"k\"": -9007199254740993}"#] {
            assert_eq!(c.json(raw), json!(raw), "{raw}");
        }
        // Mismo número escrito de otra forma: no se pierde nada.
        for raw in ["[9007199254740992]", "[1.50000000000000000000]", "[1000000000000000000000]", "[0.00000000000000001]", "[0.0000000000000000]"] {
            assert!(!rounds(raw, false), "{raw}");
        }
        assert_eq!(Cells::full().json("[9007199254740993]").to_string(), "[9007199254740993]");
        assert_eq!(Cells::full().json("[0.12345678901234567891]"), json!("[0.12345678901234567891]"));
    }

    #[test]
    fn recorta_solo_cuando_el_resultado_pesa_demasiado() {
        let big = "ñ".repeat(BUDGET / 4);
        let mut c = Cells::shown();
        assert_eq!(c.text(big.clone()), json!(big));
        assert_eq!(c.text(big.clone()), json!(big));
        let clipped = c.text(big.clone());
        let clipped = clipped.as_str().unwrap();
        assert!(clipped.len() < SMALL + 100 && clipped.contains("…\u{2063}["), "{}", clipped.len());
        assert_eq!(c.text("corto"), json!("corto"));
        assert_eq!(Cells::full().text(big.clone()), json!(big));
    }

    #[test]
    fn binario_y_decimales_de_32_bits() {
        assert_eq!(as_binary(&Cells::full().binary(&[0xDE, 0x0A])), Some("DE0A"));
        assert_eq!(*plain(&Cells::full().binary(&[1])), json!("0x01"));
        assert!(as_binary(&Cells::shown().binary(&[1, 2])).is_none());
        assert!(as_binary(&json!({ "binary": "DE" })).is_none());
        assert_eq!((float32(0.1), float32(3.4e10), float32(-2.5)), (0.1, 3.4e10, -2.5));
    }
}
