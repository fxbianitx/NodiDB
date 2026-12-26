//! Separa un script en sentencias por `;`, ignorando cadenas, identificadores entre comillas, comentarios
//! y bloques `$tag$…$tag$` (PostgreSQL); en MySQL, también `\'`, `#` y `DELIMITER`. Guarda la posición de cada sentencia para ubicar errores.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Statement {
    pub text: String,
    /// Byte de inicio dentro del script.
    pub start: usize,
}

/// Reglas léxicas que cambian entre motores.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dialect {
    /// PostgreSQL y SQLite: `''` dentro de cadenas, bloques `$tag$…$tag$`.
    Standard,
    /// MySQL/MariaDB: además `\'` escapa dentro de cadenas, `#` inicia comentario y el comando de
    /// cliente `DELIMITER //` cambia el separador (para crear procedimientos y triggers).
    MySql,
}

/// Primera palabra de la sentencia (sin comentarios delante), en mayúsculas.
pub fn first_keyword(sql: &str) -> String {
    let mut s = sql.trim_start();
    loop {
        if let Some(rest) = s.strip_prefix("--") {
            s = rest.split_once('\n').map(|(_, r)| r).unwrap_or("").trim_start();
        } else if let Some(rest) = s.strip_prefix("/*") {
            s = rest.split_once("*/").map(|(_, r)| r).unwrap_or("").trim_start();
        } else {
            break;
        }
    }
    s.split(|c: char| !c.is_ascii_alphabetic()).next().unwrap_or("").to_ascii_uppercase()
}

pub fn split_statements(sql: &str) -> Vec<Statement> {
    split_statements_with(sql, Dialect::Standard)
}

pub fn split_statements_with(sql: &str, dialect: Dialect) -> Vec<Statement> {
    let mysql = dialect == Dialect::MySql;
    let bytes = sql.as_bytes();
    let mut out = Vec::new();
    let mut delimiter = ";".to_string();
    let mut from = 0;
    let mut i = 0;
    let push = |out: &mut Vec<Statement>, from: usize, to: usize| {
        let seg = &sql[from..to];
        let trimmed = seg.trim();
        if !trimmed.is_empty() && !is_only_comments(trimmed, mysql) {
            let lead = seg.len() - seg.trim_start().len();
            out.push(Statement { text: trimmed.to_string(), start: from + lead });
        }
    };
    // Se avanza por bytes: `i` puede quedar a mitad de un carácter (ñ, á…), así que solo se recorta `sql[i..]`
    // cuando el byte de `i` es ASCII (siempre es inicio de carácter). Antes se recortaba siempre y con
    // `SELECT 1 AS año` el backend entraba en pánico (en release, panic = "abort" cierra la app).
    while i < bytes.len() {
        // `DELIMITER` empieza por d/D: así no se mira hacia atrás en cada byte (era cuadrático en líneas largas).
        if mysql && bytes[i].eq_ignore_ascii_case(&b'd') && at_line_start(bytes, i) {
            if let Some((new_delimiter, line_end)) = delimiter_command(&sql[i..]) {
                push(&mut out, from, i);
                delimiter = new_delimiter;
                i += line_end;
                from = i;
                continue;
            }
        }
        if bytes[i..].starts_with(delimiter.as_bytes()) {
            push(&mut out, from, i);
            i += delimiter.len();
            from = i;
            continue;
        }
        match bytes[i] {
            b'-' if bytes.get(i + 1) == Some(&b'-') => i = find(sql, i, "\n").unwrap_or(bytes.len()),
            b'#' if mysql => i = find(sql, i, "\n").unwrap_or(bytes.len()),
            b'/' if bytes.get(i + 1) == Some(&b'*') => i = find(sql, i + 2, "*/").map(|e| e + 2).unwrap_or(bytes.len()),
            q @ (b'\'' | b'"' | b'`') => {
                let mut j = i + 1;
                while j < bytes.len() {
                    if mysql && q != b'`' && bytes[j] == b'\\' {
                        j += 2;
                    } else if bytes[j] == q && bytes.get(j + 1) == Some(&q) {
                        j += 2;
                    } else if bytes[j] == q {
                        break;
                    } else {
                        j += 1;
                    }
                }
                i = j + 1;
            }
            b'$' if !mysql => match dollar_tag(&sql[i..]) {
                Some(tag) => i = find(sql, i + tag.len(), tag).map(|e| e + tag.len()).unwrap_or(bytes.len()),
                None => i += 1,
            },
            _ => i += 1,
        }
    }
    push(&mut out, from, bytes.len().min(sql.len()));
    out
}

/// ¿Solo hay espacios entre el último salto de línea e `i`?
fn at_line_start(bytes: &[u8], i: usize) -> bool {
    bytes[..i].iter().rev().take_while(|&&b| b != b'\n').all(u8::is_ascii_whitespace)
}

/// `DELIMITER //` al principio de una línea → (nuevo separador, bytes hasta el final de la línea).
fn delimiter_command(rest: &str) -> Option<(String, usize)> {
    let line_end = rest.find('\n').map(|e| e + 1).unwrap_or(rest.len());
    let line = rest[..line_end].trim();
    let (word, arg) = line.split_once(char::is_whitespace)?;
    if !word.eq_ignore_ascii_case("delimiter") {
        return None;
    }
    let arg = arg.trim();
    (!arg.is_empty() && !arg.contains(char::is_whitespace)).then(|| (arg.to_string(), line_end))
}

/// Línea y columna (desde 1) de una posición en caracteres (desde 1) dentro de una sentencia.
pub fn line_and_column(sql: &str, stmt: &Statement, char_position: usize) -> (u32, u32) {
    let offset: usize = stmt.text.chars().take(char_position.saturating_sub(1)).map(char::len_utf8).sum();
    let absolute = (stmt.start + offset).min(sql.len());
    let before = &sql[..absolute];
    let line = before.matches('\n').count() + 1;
    let column = before.rsplit('\n').next().unwrap_or("").chars().count() + 1;
    (line as u32, column as u32)
}

fn find(sql: &str, from: usize, needle: &str) -> Option<usize> {
    sql.get(from..)?.find(needle).map(|p| p + from)
}

fn dollar_tag(s: &str) -> Option<&str> {
    let end = s[1..].find('$')? + 1;
    let tag = &s[..=end];
    tag[1..end].chars().all(|c| c.is_ascii_alphanumeric() || c == '_').then_some(tag)
}

fn is_only_comments(s: &str, mysql: bool) -> bool {
    s.lines().all(|l| {
        let l = l.trim_start();
        l.is_empty() || l.starts_with("--") || (mysql && l.starts_with('#'))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separa_respetando_cadenas_comentarios_y_dolares() {
        let sql = "select 'a;b';\n-- c;d\nselect $f$ x; y $f$; /* ; */ select 3";
        let parts: Vec<_> = split_statements(sql).into_iter().map(|s| s.text).collect();
        assert_eq!(parts, vec!["select 'a;b'", "-- c;d\nselect $f$ x; y $f$", "/* ; */ select 3"]);
    }

    #[test]
    fn mysql_escapes_comentarios_y_delimiter() {
        let sql = "select 'it\\'s; ok';\n# nota; aquí\nselect 2;\nDELIMITER //\nCREATE PROCEDURE p() BEGIN SELECT 1; SELECT 2; END //\nDELIMITER ;\nselect 3";
        let parts: Vec<_> = split_statements_with(sql, Dialect::MySql).into_iter().map(|s| s.text).collect();
        assert_eq!(
            parts,
            vec!["select 'it\\'s; ok'", "# nota; aquí\nselect 2", "CREATE PROCEDURE p() BEGIN SELECT 1; SELECT 2; END", "select 3"]
        );
        // En PostgreSQL la barra no escapa y `#` no es comentario.
        assert_eq!(split_statements("select 'a\\'; select 2").len(), 2);
    }

    #[test]
    fn texto_no_ascii_fuera_de_cadenas_no_rompe() {
        // Antes: recortaba el texto a mitad de un carácter de varios bytes (ñ, á, espacio duro) y el
        // backend entraba en pánico; con panic = "abort" se cerraba la app entera.
        for dialect in [Dialect::Standard, Dialect::MySql] {
            let sql = "SELECT 1 AS año, 'x' AS categoría;\u{a0}SELECT * FROM categorías -- ñ\nWHERE ‘x’ = 1; select 'é'";
            let parts: Vec<_> = split_statements_with(sql, dialect).into_iter().map(|s| s.text).collect();
            assert_eq!(parts, vec!["SELECT 1 AS año, 'x' AS categoría", "SELECT * FROM categorías -- ñ\nWHERE ‘x’ = 1", "select 'é'"]);
        }
        // Separador no ASCII (DELIMITER §) en MySQL.
        let parts: Vec<_> = split_statements_with("DELIMITER §\nselect 'ñ'§select 2§", Dialect::MySql).into_iter().map(|s| s.text).collect();
        assert_eq!(parts, vec!["select 'ñ'", "select 2"]);
    }

    #[test]
    fn ubica_la_linea_del_error() {
        let sql = "select 1;\n\nselect *\nfrom nada";
        let stmts = split_statements(sql);
        assert_eq!(line_and_column(sql, &stmts[1], 15), (4, 6));
    }
}
