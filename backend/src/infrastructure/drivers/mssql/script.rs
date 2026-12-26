//! Scripts de T-SQL: lotes separados por `GO` (como SSMS y sqlcmd) y cómo ejecutar cada uno.
//!
//! Cada lote se envía entero: las variables (`DECLARE @x`) y `CREATE PROCEDURE` solo funcionan así.

use super::lexer::{words, words_with_depth};
use crate::modules::query::split::{split_statements, Statement};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Lotes del script, con su posición (byte) en el script. Las líneas `GO` (o `GO 5`) no se envían.
pub fn batches(sql: &str) -> Vec<Statement> {
    let mut out = Vec::new();
    let mut state = State::Code;
    let mut from = 0;
    let mut offset = 0;
    for line in sql.split_inclusive('\n') {
        if state == State::Code && is_go(line) {
            push(&mut out, sql, from, offset);
            from = offset + line.len();
        } else {
            state = scan(line, state);
        }
        offset += line.len();
    }
    push(&mut out, sql, from, sql.len());
    out
}

fn push(out: &mut Vec<Statement>, sql: &str, from: usize, to: usize) {
    let seg = &sql[from..to];
    let trimmed = seg.trim();
    if trimmed.is_empty() || words(trimmed).is_empty() && !trimmed.contains('\'') {
        return;
    }
    let lead = seg.len() - seg.trim_start().len();
    out.push(Statement { text: trimmed.to_string(), start: from + lead });
}

/// `EXPLAIN <lote>` (lo que envía «Explicar plan»): el lote, con su posición en el script. T-SQL no tiene esa
/// sentencia; el plan se pide con `SHOWPLAN_ALL` (ver `run::explain`), que se activa para un solo lote.
pub fn explained(sql: &str) -> Result<Option<Statement>, AppError> {
    let from = sql.len() - sql.trim_start().len();
    let Some(verb) = sql.get(from..from + VERB.len()) else { return Ok(None) };
    let rest = &sql[from + VERB.len()..];
    if !verb.eq_ignore_ascii_case(VERB) || !rest.starts_with(char::is_whitespace) {
        return Ok(None);
    }
    let mut list = batches(rest);
    match (list.pop(), list.is_empty()) {
        (Some(b), true) => Ok(Some(Statement { start: b.start + from + VERB.len(), ..b })),
        _ => Err(AppError::new(t!("driver.explainNeedsOneBatch")).with_code("VALIDATION")),
    }
}

const VERB: &str = "EXPLAIN";

/// `GO`, `go 3`, `GO -- fin`.
fn is_go(line: &str) -> bool {
    let code = line.split("--").next().unwrap_or("").trim();
    let mut parts = code.split_whitespace();
    matches!(parts.next(), Some(w) if w.eq_ignore_ascii_case("go"))
        && parts.next().map_or(true, |n| n.chars().all(|c| c.is_ascii_digit()))
        && parts.next().is_none()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum State {
    Code,
    Quote(char),
    Comment(u32),
}

/// Estado al final de la línea (cadenas, `[nombres]` y comentarios de bloque pueden ocupar varias).
fn scan(line: &str, mut state: State) -> State {
    let chars: Vec<char> = line.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let next = chars.get(i + 1).copied();
        match state {
            State::Code => match c {
                '-' if next == Some('-') => return State::Code,
                '/' if next == Some('*') => {
                    state = State::Comment(1);
                    i += 1;
                }
                '\'' | '"' => state = State::Quote(c),
                '[' => state = State::Quote(']'),
                _ => {}
            },
            State::Quote(q) if c == q => {
                if next == Some(q) {
                    i += 1;
                } else {
                    state = State::Code;
                }
            }
            State::Quote(_) => {}
            State::Comment(depth) => {
                if c == '*' && next == Some('/') {
                    state = if depth == 1 { State::Code } else { State::Comment(depth - 1) };
                    i += 1;
                } else if c == '/' && next == Some('*') {
                    state = State::Comment(depth + 1);
                    i += 1;
                }
            }
        }
        i += 1;
    }
    state
}

fn top_level_words(sql: &str) -> Vec<String> {
    words_with_depth(sql).into_iter().filter(|(_, d)| *d == 0).map(|(w, _)| w).collect()
}

const DML: [&str; 4] = ["insert", "update", "delete", "merge"];
/// Sentencias que no devuelven filas por sí mismas.
const NO_ROWS: &[&str] = &[
    "create", "alter", "drop", "truncate", "grant", "revoke", "deny", "set", "declare", "use", "begin", "commit", "rollback", "save", "print",
];
const ROW_WORDS: [&str; 5] = ["select", "exec", "execute", "output", "dbcc"];

/// Lotes que solo cuentan filas afectadas (UPDATE, CREATE TABLE…): se ejecutan para saber cuántas filas
/// cambiaron. Si alguna sentencia puede devolver filas, el lote se lee como consulta.
///
/// Las definiciones de vistas, procedimientos, funciones y triggers tampoco: se ejecutan con `sp_executesql`,
/// que no las admite («Incorrect syntax near the keyword 'VIEW'»); ni los lotes que abren o cierran
/// transacciones (`sp_executesql` exige terminar con las mismas abiertas). Van como lote normal.
pub fn counts_only(batch: &str) -> bool {
    let first = top_level_words(batch);
    if first.iter().any(|w| w == "tran" || w == "transaction") {
        return false;
    }
    if matches!(first.as_slice(), [verb, kind, ..] if (verb == "create" || verb == "alter") && is_module(kind))
        || matches!(first.as_slice(), [c, o, a, kind, ..] if c == "create" && o == "or" && a == "alter" && is_module(kind))
    {
        return false;
    }
    split_statements(batch).iter().all(|s| {
        let w = top_level_words(&s.text);
        let verb = w.iter().find(|x| *x != "with" && (DML.contains(&x.as_str()) || x.as_str() == "select")).map(String::as_str);
        match w.first().map(String::as_str) {
            Some("with") => matches!(verb, Some(v) if DML.contains(&v)) && !w.iter().any(|x| x == "output"),
            Some(v) if DML.contains(&v) => !w.iter().any(|x| x == "output"),
            Some(v) if NO_ROWS.contains(&v) => !w.iter().any(|x| ROW_WORDS.contains(&x.as_str())),
            _ => false,
        }
    })
}

fn is_module(kind: &str) -> bool {
    matches!(kind, "procedure" | "proc" | "function" | "trigger" | "view")
}

/// Posición (carácter, desde 1) del comienzo de la línea `line` del lote; si el error cita un fragmento
/// («near 'FROMM'»), la de ese fragmento dentro de la línea.
pub fn char_position(text: &str, line: u32, near: Option<&str>) -> usize {
    let line = line.max(1) as usize;
    let start: usize = text.split('\n').take(line - 1).map(|l| l.chars().count() + 1).sum();
    let Some(near) = near.filter(|n| !n.is_empty()) else { return start + 1 };
    let current = text.split('\n').nth(line - 1).unwrap_or("");
    // Minúsculas solo ASCII: `to_lowercase` cambia la longitud de algunos caracteres («İ») y el índice
    // caería en otro sitio o a mitad de un carácter (lo que cerraría la app).
    match current.to_ascii_lowercase().find(&near.to_ascii_lowercase()) {
        Some(byte) => start + current[..byte].chars().count() + 1,
        None => start + 1,
    }
}

/// «Incorrect syntax near 'FROMM'.» → «FROMM».
pub fn near(message: &str) -> Option<&str> {
    let from = message.find("near '")? + "near '".len();
    let to = message[from..].find('\'')? + from;
    Some(&message[from..to])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separa_lotes_por_go() {
        let sql = "SELECT 1\nGO\n-- nada\nGO 2\nCREATE VIEW v AS SELECT 'GO\nGO' AS x\ngo\nSELECT 3";
        let b = batches(sql);
        let texts: Vec<&str> = b.iter().map(|s| s.text.as_str()).collect();
        assert_eq!(texts, vec!["SELECT 1", "CREATE VIEW v AS SELECT 'GO\nGO' AS x", "SELECT 3"]);
        assert_eq!(&sql[b[1].start..b[1].start + 6], "CREATE");
        assert_eq!(batches("/* GO\nGO */ SELECT 1").len(), 1);
        assert!(!is_go("GOTO fin"));
    }

    #[test]
    fn reconoce_explicar_plan() {
        let sql = "  explain\n SELECT 1";
        let b = explained(sql).unwrap().unwrap();
        assert_eq!((b.text.as_str(), &sql[b.start..]), ("SELECT 1", "SELECT 1"));
        for other in ["SELECT 1", "EXPLAINED 1", "EXPLAIN", "ñ", ""] {
            assert!(explained(other).unwrap().is_none(), "{other}");
        }
        // Tras un GO, otro lote podría desactivar el plan y ejecutarse de verdad.
        for bad in ["EXPLAIN SELECT 1\nGO\nDELETE FROM t", "EXPLAIN  -- nada"] {
            assert_eq!(explained(bad).err().unwrap().code.as_deref(), Some("VALIDATION"), "{bad}");
        }
    }

    #[test]
    fn distingue_lotes_que_devuelven_filas() {
        assert!(counts_only("UPDATE t SET a = 1 WHERE id = 2"));
        assert!(counts_only("INSERT INTO t SELECT * FROM u; DELETE FROM v"));
        assert!(counts_only("WITH x AS (SELECT 1 AS a) DELETE FROM t WHERE a IN (SELECT a FROM x)"));
        assert!(counts_only("CREATE TABLE t (id int); DROP TABLE u"));
        assert!(!counts_only("CREATE PROCEDURE p AS BEGIN UPDATE t SET a = 1; END"));
        assert!(!counts_only("CREATE OR ALTER VIEW v AS SELECT 1 AS a"));
        assert!(!counts_only("BEGIN TRAN; UPDATE t SET a = 1"));
        assert!(counts_only("SET NOCOUNT ON; DECLARE @x int = 1; UPDATE t SET a = @x"));
        assert!(!counts_only("SELECT * FROM t"));
        assert!(!counts_only("UPDATE t SET a = 1 OUTPUT inserted.*"));
        assert!(!counts_only("DECLARE @x int = 1; SELECT @x"));
        assert!(!counts_only("EXEC sp_who"));
        assert!(!counts_only("sp_help 't'"));
    }

    #[test]
    fn ubica_el_error_en_la_linea() {
        assert_eq!(char_position("SELECT *\nFROMM t", 2, near("Incorrect syntax near 'FROMM'.")), 10);
        assert_eq!(char_position("SELECT 1\nSELECT x", 2, None), 10);
    }

    #[test]
    fn texto_no_ascii_no_rompe_la_posicion() {
        assert_eq!(char_position("SELECT 'İİ' FROMM", 1, Some("FROMM")), 13);
    }
}
