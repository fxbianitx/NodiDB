//! Léxico mínimo de Firebird para separar sentencias y para el guardián de solo lectura: palabras y símbolos,
//! saltando comentarios (`--`, `/* */`), cadenas (`'…'`, `q'{…}'`) e identificadores entre comillas (`"…"`).

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Palabra clave, nombre sin comillas o número.
    Word,
    /// Identificador entre comillas dobles (nunca es palabra clave).
    Quoted,
    /// Cadena de texto.
    Str,
    /// Cualquier otro carácter (`;`, `(`, `,`…).
    Sym,
}

#[derive(Debug, Clone, Copy)]
pub struct Token {
    pub kind: Kind,
    pub start: usize,
    pub end: usize,
}

impl Token {
    pub fn text<'a>(&self, sql: &'a str) -> &'a str {
        &sql[self.start..self.end]
    }

    /// ¿Es esta palabra (sin distinguir mayúsculas)?
    pub fn is(&self, sql: &str, word: &str) -> bool {
        self.kind == Kind::Word && self.text(sql).eq_ignore_ascii_case(word)
    }
}

fn word_char(c: char) -> bool {
    c.is_alphanumeric() || c == '_' || c == '$'
}

/// Cierre de `q'X…X'`: los pares (), [], {}, <> o el mismo carácter.
fn q_close(open: char) -> char {
    match open {
        '(' => ')',
        '[' => ']',
        '{' => '}',
        '<' => '>',
        c => c,
    }
}

/// Byte donde termina el token que empieza en `i` (comentarios: `None`, se saltan).
fn scan(sql: &str, i: usize) -> (Option<Kind>, usize) {
    let rest = &sql[i..];
    let mut chars = rest.char_indices();
    let (_, c) = chars.next().unwrap_or((0, ' '));
    let find_from = |from: usize, pat: &str| rest[from..].find(pat).map(|e| i + from + e + pat.len()).unwrap_or(sql.len());
    if rest.starts_with("--") {
        return (None, rest.find('\n').map(|e| i + e).unwrap_or(sql.len()));
    }
    if rest.starts_with("/*") {
        return (None, find_from(2, "*/"));
    }
    if (c == 'q' || c == 'Q') && rest[1..].starts_with('\'') {
        if let Some(open) = rest[2..].chars().next() {
            let close = format!("{}'", q_close(open));
            return (Some(Kind::Str), find_from(2 + open.len_utf8(), &close));
        }
    }
    if c == '\'' || c == '"' {
        let mut j = 1;
        let bytes = rest.as_bytes();
        let q = c as u8;
        while j < bytes.len() {
            if bytes[j] == q && bytes.get(j + 1) == Some(&q) {
                j += 2;
            } else if bytes[j] == q {
                return (Some(if c == '"' { Kind::Quoted } else { Kind::Str }), i + j + 1);
            } else {
                j += 1;
            }
        }
        return (Some(if c == '"' { Kind::Quoted } else { Kind::Str }), sql.len());
    }
    if word_char(c) {
        let end = rest.char_indices().find(|(_, ch)| !word_char(*ch)).map(|(e, _)| i + e).unwrap_or(sql.len());
        return (Some(Kind::Word), end);
    }
    if c.is_whitespace() {
        return (None, i + c.len_utf8());
    }
    (Some(Kind::Sym), i + c.len_utf8())
}

/// Todos los tokens de `sql`, en orden.
pub fn tokens(sql: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < sql.len() {
        let (kind, end) = scan(sql, i);
        if let Some(kind) = kind {
            out.push(Token { kind, start: i, end });
        }
        i = end.max(i + 1);
        while !sql.is_char_boundary(i) {
            i += 1;
        }
    }
    out
}

/// Siguiente token desde el byte `i` (para el separador, que avanza a su ritmo).
pub fn next_token(sql: &str, mut i: usize) -> Option<Token> {
    while i < sql.len() {
        let (kind, end) = scan(sql, i);
        if let Some(kind) = kind {
            return Some(Token { kind, start: i, end });
        }
        i = end.max(i + 1);
        while !sql.is_char_boundary(i) {
            i += 1;
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn salta_cadenas_y_comentarios() {
        let sql = "select 'a;b', \"x;y\", q'{c'd}' -- gen_id\n/* ; */ from t;";
        let t: Vec<(Kind, &str)> = tokens(sql).iter().map(|t| (t.kind, t.text(sql))).collect();
        assert_eq!(
            t,
            vec![
                (Kind::Word, "select"),
                (Kind::Str, "'a;b'"),
                (Kind::Sym, ","),
                (Kind::Quoted, "\"x;y\""),
                (Kind::Sym, ","),
                (Kind::Str, "q'{c'd}'"),
                (Kind::Word, "from"),
                (Kind::Word, "t"),
                (Kind::Sym, ";"),
            ]
        );
        assert_eq!(tokens("select 1 as año").len(), 4);
    }
}
