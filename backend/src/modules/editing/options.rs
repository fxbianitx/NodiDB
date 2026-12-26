//! Valores permitidos de una columna, para mostrar un selector en vez de texto libre:
//! `ENUM('a','b')` de MySQL y restricciones `CHECK (columna IN ('a', 'b'))` de cualquier motor
//! (PostgreSQL las guarda como `(columna)::text = ANY (ARRAY['a'::text, …])`).
//!
//! Solo se aceptan restricciones que no digan nada más: si el CHECK combina otra condición (`OR …`), no se
//! sabe qué valores son válidos y la columna sigue siendo de texto.

/// `enum('a','b')` → `["a", "b"]`. `set(…)` no: admite varios valores a la vez.
pub fn mysql_enum(column_type: &str) -> Option<Vec<String>> {
    let t = column_type.trim();
    let inner = t.strip_prefix("enum(").or_else(|| t.strip_prefix("ENUM("))?.strip_suffix(')')?;
    literal_list(inner)
}

/// Lista de valores de un CHECK que solo restringe `column` a una lista fija.
pub fn check_in_list(check: &str, column: &str) -> Option<Vec<String>> {
    // MySQL muestra las comillas de CHECK_CLAUSE como `\'`.
    let text = check.replace("\\'", "'");
    let body = strip_check_keyword(&text);
    // Minúsculas solo ASCII: así `lower` y `body` miden lo mismo en bytes y los índices de uno valen en el otro
    // (`to_lowercase` puede cambiar la longitud de algunos caracteres y el recorte caía a mitad de uno).
    let lower = body.to_ascii_lowercase();
    let col = column.to_ascii_lowercase();
    for (start, len) in identifier_spans(&lower, &col) {
        let mut i = start + len;
        i = skip_casts(body, i);
        let rest = &lower[i..];
        let after_op = if let Some(r) = rest.strip_prefix("in") {
            i + 2 + (r.len() - r.trim_start().len())
        } else if let Some(r) = rest.strip_prefix("= any") {
            i + 5 + (r.len() - r.trim_start().len())
        } else if let Some(r) = rest.strip_prefix("=any") {
            i + 4 + (r.len() - r.trim_start().len())
        } else {
            continue;
        };
        let Some(end) = balanced_end(body, after_op) else { continue };
        let Some(values) = literal_list(&body[after_op..end]) else { continue };
        // Lo que queda fuera de `columna IN (…)` solo pueden ser paréntesis y casts.
        let outside = format!("{} {}", &body[..start], &body[end..]);
        let leftover = outside.chars().filter(|c| !matches!(c, '(' | ')' | ' ' | '\t' | '\n' | '\r')).collect::<String>();
        if leftover.is_empty() || is_only_casts(&leftover) {
            return Some(values);
        }
    }
    None
}

/// SQL Server guarda `CHECK (status IN ('a', 'b'))` como `([status]='b' OR [status]='a')` (al revés y, si
/// eran Unicode, con `N'…'`). Solo vale si todas las partes comparan `column` con un literal.
pub fn check_or_equals(check: &str, column: &str) -> Option<Vec<String>> {
    let body = strip_parens(strip_check_keyword(check));
    let parts = split_top_level_or(body);
    if parts.len() < 2 {
        return None;
    }
    let col = column.to_lowercase();
    let mut values = Vec::with_capacity(parts.len());
    for part in parts {
        let (left, right) = strip_parens(part).split_once('=')?;
        let name = left.trim().trim_start_matches('[').trim_end_matches(']').to_lowercase();
        if name != col {
            return None;
        }
        let lit = right.trim();
        let lit = lit.strip_prefix('N').or_else(|| lit.strip_prefix('n')).unwrap_or(lit);
        let inner = lit.strip_prefix('\'')?.strip_suffix('\'')?;
        if inner.replace("''", "").contains('\'') {
            return None;
        }
        values.push(inner.replace("''", "'"));
    }
    values.reverse();
    Some(values)
}

/// Quita los paréntesis que envuelven todo el texto.
fn strip_parens(s: &str) -> &str {
    let mut t = s.trim();
    while t.starts_with('(') && balanced_end(t, 0) == Some(t.len()) {
        t = t[1..t.len() - 1].trim();
    }
    t
}

/// Partes separadas por `OR` fuera de comillas y paréntesis.
fn split_top_level_or(s: &str) -> Vec<&str> {
    let b = s.as_bytes();
    let (mut parts, mut from, mut depth, mut quoted, mut i) = (Vec::new(), 0, 0i32, false, 0);
    while i < b.len() {
        match b[i] {
            b'\'' => quoted = !quoted,
            b'(' if !quoted => depth += 1,
            b')' if !quoted => depth -= 1,
            b' ' if !quoted && depth == 0 && b.len() > i + 4 && b[i..i + 4].eq_ignore_ascii_case(b" or ") => {
                parts.push(&s[from..i]);
                i += 4;
                from = i;
                continue;
            }
            _ => {}
        }
        i += 1;
    }
    parts.push(&s[from..]);
    parts
}

/// Cada `CHECK (…)` de una sentencia `CREATE TABLE` (SQLite guarda el texto original), con su paréntesis.
pub fn check_clauses(create_sql: &str) -> Vec<String> {
    let lower = create_sql.to_ascii_lowercase();
    let b = lower.as_bytes();
    let mut out = Vec::new();
    let mut quoted = false;
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'\'' => quoted = !quoted,
            b'c' if !quoted && lower[i..].starts_with("check") && (i == 0 || !(b[i - 1].is_ascii_alphanumeric() || b[i - 1] == b'_')) => {
                let open = i + 5 + (lower[i + 5..].len() - lower[i + 5..].trim_start().len());
                if let Some(end) = balanced_end(create_sql, open) {
                    out.push(create_sql[open..end].to_string());
                    i = end;
                    continue;
                }
            }
            _ => {}
        }
        i += 1;
    }
    out
}

fn strip_check_keyword(s: &str) -> &str {
    let t = s.trim();
    if t.as_bytes().get(..5).is_some_and(|w| w.eq_ignore_ascii_case(b"check")) { t[5..].trim_start() } else { t }
}

/// Posiciones donde aparece el nombre de la columna como identificador (con o sin comillas).
fn identifier_spans(lower: &str, col: &str) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    for quoted in [format!("\"{col}\""), format!("`{col}`"), format!("[{col}]")] {
        out.extend(lower.match_indices(&quoted).map(|(i, m)| (i, m.len())));
    }
    let is_word = |c: char| c.is_alphanumeric() || c == '_' || c == '$';
    for (i, m) in lower.match_indices(col) {
        let before = lower[..i].chars().next_back();
        let after = lower[i + m.len()..].chars().next();
        if !before.is_some_and(|c| is_word(c) || matches!(c, '"' | '`' | '[' | '\'' | '.'))
            && !after.is_some_and(|c| is_word(c) || matches!(c, '"' | '`' | ']' | '\''))
        {
            out.push((i, m.len()));
        }
    }
    out.sort();
    out
}

/// Salta `)`, espacios y casts (`::text`, `::character varying`) tras el identificador.
fn skip_casts(s: &str, mut i: usize) -> usize {
    let b = s.as_bytes();
    loop {
        while i < b.len() && matches!(b[i], b' ' | b')' | b'\t' | b'\n') {
            i += 1;
        }
        if s[i..].starts_with("::") {
            i += 2;
            while i < b.len() && (b[i].is_ascii_alphanumeric() || matches!(b[i], b'_' | b' ' | b'"')) {
                // Un cast puede tener espacios («character varying») pero acaba antes de un operador.
                if s[i..].to_lowercase().starts_with(" in") || s[i..].starts_with(" =") || s[i..].starts_with(" ") && s[i + 1..].starts_with('=') {
                    break;
                }
                i += 1;
            }
            continue;
        }
        return i;
    }
}

/// Fin (exclusivo) del grupo `( … )` que empieza en `i`, con las comillas en cuenta.
fn balanced_end(s: &str, i: usize) -> Option<usize> {
    let b = s.as_bytes();
    if b.get(i) != Some(&b'(') {
        return None;
    }
    let (mut depth, mut j, mut quoted) = (0i32, i, false);
    while j < b.len() {
        match b[j] {
            b'\'' if quoted && b.get(j + 1) == Some(&b'\'') => j += 1,
            b'\'' => quoted = !quoted,
            b'(' | b'[' if !quoted => depth += 1,
            b')' | b']' if !quoted => {
                depth -= 1;
                if depth == 0 {
                    return Some(j + 1);
                }
            }
            _ => {}
        }
        j += 1;
    }
    None
}

/// Literales entre comillas simples separados por comas; fuera de ellos solo se admiten paréntesis,
/// `ARRAY[…]`, casts y prefijos de juego de caracteres (`_utf8mb4'a'`). Si hay otra cosa, `None`.
fn literal_list(s: &str) -> Option<Vec<String>> {
    let mut values = Vec::new();
    let mut other = String::new();
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\'' {
            let mut v = String::new();
            loop {
                match chars.next()? {
                    '\'' if chars.peek() == Some(&'\'') => {
                        chars.next();
                        v.push('\'');
                    }
                    '\'' => break,
                    x => v.push(x),
                }
            }
            values.push(v);
        } else {
            other.push(c);
        }
    }
    let rest = other.to_lowercase().replace("array", "").replace("_utf8mb4", "").replace("_utf8mb3", "").replace("_utf8", "").replace("_latin1", "");
    let rest: String = rest.chars().filter(|c| !matches!(c, '(' | ')' | '[' | ']' | ',' | ' ' | '\t' | '\n')).collect();
    (!values.is_empty() && (rest.is_empty() || is_only_casts(&rest))).then_some(values)
}

/// `::text::charactervarying[]` y similares (sin espacios).
fn is_only_casts(s: &str) -> bool {
    s.split("::").enumerate().all(|(i, part)| if i == 0 { part.is_empty() } else { !part.is_empty() && part.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '"') })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(items: &[&str]) -> Option<Vec<String>> {
        Some(items.iter().map(|s| s.to_string()).collect())
    }

    #[test]
    fn enum_de_mysql() {
        assert_eq!(mysql_enum("enum('active','inactive')"), v(&["active", "inactive"]));
        assert_eq!(mysql_enum("enum('it''s','b')"), v(&["it's", "b"]));
        assert_eq!(mysql_enum("set('a','b')"), None);
        assert_eq!(mysql_enum("varchar(10)"), None);
    }

    #[test]
    fn check_in_de_cada_motor() {
        // PostgreSQL (pg_get_constraintdef)
        let pg = "CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying])::text[])))";
        assert_eq!(check_in_list(pg, "status"), v(&["active", "inactive"]));
        assert_eq!(check_in_list("CHECK ((estado = ANY (ARRAY['a'::text, 'b'::text])))", "estado"), v(&["a", "b"]));
        // MySQL (CHECK_CLAUSE)
        assert_eq!(check_in_list("(`status` in (_utf8mb4\\'on\\',_utf8mb4\\'off\\'))", "status"), v(&["on", "off"]));
        assert_eq!(check_in_list("(`status` in (_utf8mb4'on',_utf8mb4'off'))", "status"), v(&["on", "off"]));
        // SQLite (texto del CREATE TABLE)
        assert_eq!(check_in_list("CHECK (status IN ('a', 'b'))", "status"), v(&["a", "b"]));
        assert_eq!(check_in_list("check(\"Status\" in ('x'))", "Status"), v(&["x"]));
    }

    #[test]
    fn saca_los_check_de_un_create_table() {
        let sql = "CREATE TABLE t (id INTEGER PRIMARY KEY, status TEXT CHECK (status IN ('a', 'b')), note TEXT DEFAULT 'check (x)',
                   kind TEXT, CHECK(kind IN ('x','y')), CONSTRAINT p CHECK (id > 0))";
        let checks = check_clauses(sql);
        assert_eq!(checks, ["(status IN ('a', 'b'))", "(kind IN ('x','y'))", "(id > 0)"]);
        assert_eq!(checks.iter().find_map(|c| check_in_list(c, "kind")), v(&["x", "y"]));
        assert_eq!(checks.iter().find_map(|c| check_in_list(c, "status")), v(&["a", "b"]));
        assert_eq!(checks.iter().find_map(|c| check_in_list(c, "note")), None);
    }

    #[test]
    fn texto_no_ascii_no_rompe() {
        // Antes: recortes a mitad de un carácter (ñ, á, İ) hacían entrar en pánico al backend.
        assert_eq!(check_or_equals("([año]='x' OR [año]=N'ñé')", "año"), v(&["ñé", "x"]));
        assert_eq!(check_or_equals("([x] ñé OR [x]='a')", "x"), None);
        assert_eq!(check_in_list("xxñ", "x"), None);
        assert_eq!(check_in_list("CHECK (İstatus IN ('a') OR estado IN ('b'))", "estado"), None);
        assert_eq!(check_in_list("CHECK (categoría IN ('sí', 'no'))", "categoría"), v(&["sí", "no"]));
        assert_eq!(check_clauses("CREATE TABLE İ (a TEXT CHECK (a IN ('x')))"), ["(a IN ('x'))"]);
    }

    #[test]
    fn check_de_sql_server() {
        assert_eq!(check_or_equals("([status]='inactive' OR [status]='active')", "status"), v(&["active", "inactive"]));
        assert_eq!(check_or_equals("([estado]=N'b' OR [estado]=N'a' OR [estado]=N'it''s')", "estado"), v(&["it's", "a", "b"]));
        assert_eq!(check_or_equals("([status]='a' OR [other]='b')", "status"), None);
        assert_eq!(check_or_equals("([status]='a' OR [status] IS NULL)", "status"), None);
        assert_eq!(check_or_equals("([status]='a')", "status"), None);
        assert_eq!(check_or_equals("([price]>(0))", "price"), None);
    }

    #[test]
    fn ignora_restricciones_que_dicen_algo_mas() {
        assert_eq!(check_in_list("CHECK (status IN ('a', 'b') OR other IS NULL)", "status"), None);
        assert_eq!(check_in_list("CHECK (substatus IN ('a'))", "status"), None);
        assert_eq!(check_in_list("CHECK (status IN (lower(name), 'b'))", "status"), None);
        assert_eq!(check_in_list("CHECK (price > 0)", "price"), None);
        assert_eq!(check_in_list("CHECK (status = 'a')", "status"), None);
    }
}
