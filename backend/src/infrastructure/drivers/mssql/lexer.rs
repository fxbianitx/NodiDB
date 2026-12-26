//! Piezas de un texto T-SQL (palabras, nombres citados, paréntesis…), sin cadenas ni comentarios. Lo que decide si
//! algo escribe (`guard.rs`) depende de ver las mismas palabras que el servidor: las rarezas de aquí están
//! comprobadas contra SQL Server 2022.

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Token {
    /// Palabra sin citar, en minúsculas.
    Word(String),
    /// `[nombre]` o `"nombre"`.
    Name,
    /// `'texto'`.
    Text,
    Number,
    Open,
    Close,
    Semicolon,
    Other,
}

pub struct Tokens {
    pub list: Vec<Token>,
    /// Falso si termina dentro de una cadena, un nombre o un comentario de bloque.
    pub closed: bool,
}

pub fn tokens(sql: &str) -> Tokens {
    let chars: Vec<char> = sql.chars().collect();
    let mut list = Vec::new();
    let mut closed = true;
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let next = chars.get(i + 1).copied();
        match c {
            '-' if next == Some('-') => {
                // Un `\r` suelto también termina el comentario.
                while i < chars.len() && !matches!(chars[i], '\n' | '\r') {
                    i += 1;
                }
            }
            '/' if next == Some('*') => (i, closed) = skip_comment(&chars, i),
            '\'' | '"' | '[' => {
                (i, closed) = skip_quoted(&chars, i);
                list.push(if c == '\'' { Token::Text } else { Token::Name });
            }
            c if c.is_ascii_digit() => {
                list.push(Token::Number);
                i = number(&chars, i, &mut list);
            }
            c if starts_word(c) => {
                let end = word_end(&chars, i);
                list.push(word(&chars[i..end]));
                i = end;
            }
            _ => {
                match c {
                    '(' => list.push(Token::Open),
                    ')' => list.push(Token::Close),
                    ';' => list.push(Token::Semicolon),
                    c if c.is_whitespace() => {}
                    _ => list.push(Token::Other),
                }
                i += 1;
            }
        }
    }
    Tokens { list, closed }
}

/// Palabras con su profundidad de paréntesis.
pub fn words_with_depth(sql: &str) -> Vec<(String, i32)> {
    let mut depth = 0;
    let mut out = Vec::new();
    for t in tokens(sql).list {
        match t {
            Token::Open => depth += 1,
            Token::Close => depth -= 1,
            Token::Word(w) => out.push((w, depth)),
            _ => {}
        }
    }
    out
}

pub fn words(sql: &str) -> Vec<String> {
    words_with_depth(sql).into_iter().map(|(w, _)| w).collect()
}

fn starts_word(c: char) -> bool {
    c.is_alphabetic() || matches!(c, '_' | '@' | '#')
}

fn word_end(chars: &[char], from: usize) -> usize {
    from + chars[from..].iter().take_while(|c| c.is_alphanumeric() || matches!(c, '_' | '@' | '#' | '$')).count()
}

fn word(chars: &[char]) -> Token {
    Token::Word(chars.iter().collect::<String>().to_lowercase())
}

/// Un número y lo que lleve pegado. El servidor no pide espacio después: `0xUPDATE` es `0x UPDATE`, `1DELETE` es
/// `1 DELETE` y `1eDELETE` es `1e DELETE`. Si detrás hay una `e`, puede ser el exponente o el principio de la
/// palabra (`1EXEC`): se dan las dos lecturas.
fn number(chars: &[char], from: usize, list: &mut Vec<Token>) -> usize {
    let count = |at: usize, ok: fn(&char) -> bool| chars[at.min(chars.len())..].iter().take_while(|c| ok(c)).count();
    let mut push = |at: usize| {
        if chars.get(at).is_some_and(|c| starts_word(*c)) {
            let end = word_end(chars, at);
            list.push(word(&chars[at..end]));
            return end;
        }
        at
    };
    if chars[from] == '0' && matches!(chars.get(from + 1), Some('x' | 'X')) {
        return push(from + 2 + count(from + 2, char::is_ascii_hexdigit));
    }
    let end = from + count(from, |c| c.is_ascii_digit() || *c == '.');
    if !matches!(chars.get(end), Some('e' | 'E')) {
        return push(end);
    }
    let whole = push(end);
    let mut exponent = end + 1;
    if matches!(chars.get(exponent), Some('+' | '-')) && chars.get(exponent + 1).is_some_and(char::is_ascii_digit) {
        exponent += 1;
    }
    push(exponent + count(exponent, char::is_ascii_digit)).max(whole)
}

/// Fin de un comentario de bloque (se anidan) y si está cerrado.
fn skip_comment(chars: &[char], mut i: usize) -> (usize, bool) {
    let mut level = 0;
    while i < chars.len() {
        match (chars[i], chars.get(i + 1)) {
            ('/', Some('*')) => {
                level += 1;
                i += 2;
            }
            ('*', Some('/')) => {
                level -= 1;
                i += 2;
                if level == 0 {
                    return (i, true);
                }
            }
            _ => i += 1,
        }
    }
    (i, false)
}

/// Fin de `'…'`, `"…"` o `[…]` (el cierre doblado no cierra) y si está cerrado.
fn skip_quoted(chars: &[char], from: usize) -> (usize, bool) {
    let close = if chars[from] == '[' { ']' } else { chars[from] };
    let mut i = from + 1;
    while i < chars.len() {
        if chars[i] == close {
            if chars.get(i + 1) != Some(&close) {
                return (i + 1, true);
            }
            i += 1;
        }
        i += 1;
    }
    (i, false)
}
