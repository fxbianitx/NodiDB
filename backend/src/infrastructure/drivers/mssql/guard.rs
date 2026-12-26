//! Qué SQL se deja pasar cuando no se puede escribir. SQL Server no tiene sesiones ni transacciones de solo
//! lectura, así que se decide aquí, antes de enviar nada, con las mismas reglas léxicas que el servidor
//! (`lexer.rs`). Ante la duda se rechaza. Además, quien llama deshace siempre la transacción.

use super::lexer::{tokens, words, Token};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, Text};

/// Palabras que escriben o ejecutan código. `COMMIT` y `ROLLBACK` cerrarían la transacción que se deshace.
const WRITES: &[&str] = &[
    "insert", "update", "delete", "merge", "create", "alter", "drop", "truncate", "exec", "execute", "grant", "revoke", "deny", "into",
    "backup", "restore", "dbcc", "bulk", "kill", "shutdown", "reconfigure", "writetext", "updatetext", "openrowset", "openquery",
    "opendatasource", "commit", "rollback", "save", "enable", "disable", "sp_executesql",
];
/// Las que no son reservadas: en un filtro pueden ser el nombre de una columna.
const NOT_RESERVED: &[&str] = &["enable", "disable", "sp_executesql"];

/// Con qué puede empezar un lote que solo lee. Cualquier otro nombre al principio es una llamada a un
/// procedimiento: SQL Server permite omitir `EXEC` en la primera sentencia del lote (`dbo.borrar_todo 1`).
const STARTS: &[&str] = &[
    "select", "with", "declare", "set", "if", "while", "begin", "print", "raiserror", "throw", "use", "waitfor", "return", "goto", "open",
    "fetch", "close", "deallocate",
];

/// Por qué el lote no puede ejecutarse en solo lectura («usa «DELETE», que…»), o None si solo lee.
pub fn blocked(batch: &str) -> Option<Text> {
    let words = words(batch);
    if let Some(w) = words.iter().find(|w| WRITES.contains(&w.as_str())) {
        return Some(t!("driver.usesAWritingWord", word = w.to_uppercase()));
    }
    // Avanza la secuencia, y eso no se deshace con la transacción.
    if words.windows(3).any(|w| w == ["next", "value", "for"]) {
        return Some(t!("driver.usesNextValueFor"));
    }
    let first = tokens(batch).list.into_iter().find(|t| !matches!(t, Token::Semicolon | Token::Other));
    match first {
        Some(Token::Word(w)) if !STARTS.contains(&w.as_str()) => Some(t!("driver.startsWithAProcedure", name = w)),
        Some(Token::Name) => Some(t!("driver.startsWithAName")),
        _ => None,
    }
}

/// La condición libre del visor de tabla va dentro de `WHERE (…)`: tiene que ser una sola expresión, sin forma de
/// cerrar ese paréntesis y añadir otra sentencia (T-SQL ni siquiera exige `;` entre una y otra).
pub fn check_condition(raw: &str) -> Result<(), AppError> {
    let invalid = |why: Text| Err(AppError::new(t!("driver.filterMustBeOneCondition", why = why)).with_code("VALIDATION"));
    let read = tokens(raw);
    let mut depth = 0i32;
    for t in &read.list {
        match t {
            Token::Open => depth += 1,
            Token::Close => depth -= 1,
            Token::Semicolon => return invalid(t!("driver.filterHasASemicolon")),
            Token::Word(w) if WRITES.contains(&w.as_str()) && !NOT_RESERVED.contains(&w.as_str()) => {
                return invalid(t!("driver.filterUsesAWritingWord", word = w.to_uppercase()));
            }
            _ => {}
        }
        if depth < 0 {
            return invalid(t!("driver.filterHasAnExtraParenthesis"));
        }
    }
    if depth > 0 {
        return invalid(t!("driver.filterLacksAParenthesis"));
    }
    if !read.closed {
        return invalid(t!("driver.filterHasSomethingUnclosed"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detecta_escrituras_fuera_de_cadenas() {
        for ok in [
            "SELECT 'delete' AS [update], delete_flag FROM t -- drop",
            "SELECT raw FROM t WHERE raw = 0x01DBCC AND n > 1e5",
            ";WITH x AS (SELECT 1 a) SELECT a FROM x",
            "(SELECT 1) UNION (SELECT 2)",
            "SET NOCOUNT ON; SELECT next, value FROM t",
        ] {
            assert!(blocked(ok).is_none(), "{ok}");
        }
        for (sql, word) in [
            ("SELECT * INTO copia FROM t", "INTO"),
            ("WITH x AS (SELECT 1 a) DELETE FROM t", "DELETE"),
            ("EXEC('DROP TABLE t')", "EXEC"),
            ("SELECT 1; COMMIT", "COMMIT"),
            ("SELECT NEXT VALUE FOR s", "NEXT VALUE FOR"),
            // El servidor separa el número de la palabra que lleva pegada.
            ("SELECT 1DELETE FROM t", "DELETE"),
            ("SELECT 1eDELETE FROM t", "DELETE"),
            ("SELECT 1.5e-3DELETE FROM t", "DELETE"),
            ("SELECT 1EXEC('x')", "EXEC"),
            ("SELECT 0xUPDATE t SET a = 1", "UPDATE"),
            // Un retorno de carro suelto termina el comentario.
            ("SELECT 1 -- nota\rDELETE FROM t", "DELETE"),
        ] {
            assert!(blocked(sql).is_some_and(|m| m.message.contains(&format!("«{word}»"))), "{sql}: {:?}", blocked(sql));
        }
    }

    #[test]
    fn detecta_procedimientos_sin_exec() {
        for sql in ["sp_rename 'a', 'b'", "dbo.vaciar 1", "[dbo].[vaciar] @x = 1", "\"vaciar\"", "/* a */ -- b\nvaciar", "\u{1}vaciar"] {
            assert!(blocked(sql).is_some_and(|m| m.message.contains("procedimiento")), "{sql}: {:?}", blocked(sql));
        }
    }

    #[test]
    fn el_filtro_es_una_sola_condicion() {
        for ok in ["a = 1", "(a = 1) OR (b IN (1, 2))", "a = ');' AND [x)] = \"y;\" /* ) */", "enable = 1", "[delete] = 0"] {
            assert!(check_condition(ok).is_ok(), "{ok}");
        }
        for bad in [
            "1 = 1); DELETE FROM t; SELECT (1",
            "1 = 1) DELETE FROM t WHERE (1 = 1",
            "1 = 1) SELECT (1",
            "1 = 1 --\r) SELECT (1",
            "(a = 1",
            "a = 1; b",
            "a = 'x",
            "a = 1 /* x",
            "a = [x",
        ] {
            let err = check_condition(bad).err().unwrap_or_else(|| panic!("debió fallar: {bad}"));
            assert_eq!(err.code.as_deref(), Some("VALIDATION"));
        }
    }
}
