//! Separa un script de Firebird en sentencias. Como `isql`: `SET TERM ^ ;` cambia el separador. Sin SET TERM, no
//! corta dentro de un bloque PSQL (EXECUTE BLOCK, CREATE … PROCEDURE/FUNCTION/TRIGGER/PACKAGE): una vez visto `AS`,
//! espera al `END` que cierra el primer `BEGIN` (las declaraciones `DECLARE x INT;` van antes y no cortan).

use super::lexer::{next_token, Kind, Token};
use crate::modules::query::split::Statement;

#[derive(Default)]
struct State {
    count: usize,
    head: Vec<String>,
    psql: bool,
    seen_as: bool,
    entered: bool,
    depth: i32,
}

fn is_psql_head(head: &[String]) -> bool {
    let words: Vec<&str> = head.iter().map(String::as_str).collect();
    if words.starts_with(&["EXECUTE", "BLOCK"]) {
        return true;
    }
    let rest: &[&str] = match words.as_slice() {
        ["CREATE", "OR", "ALTER", rest @ ..] => rest,
        ["CREATE" | "ALTER" | "RECREATE", rest @ ..] => rest,
        _ => return false,
    };
    matches!(rest.first(), Some(&("PROCEDURE" | "FUNCTION" | "TRIGGER" | "PACKAGE")))
}

impl State {
    fn feed(&mut self, tk: &Token, sql: &str, semicolon: bool) {
        self.count += 1;
        if tk.kind != Kind::Word {
            return;
        }
        let w = tk.text(sql).to_ascii_uppercase();
        if self.head.len() < 4 {
            self.head.push(w.clone());
            self.psql = self.psql || (semicolon && is_psql_head(&self.head));
        }
        if !self.psql {
            return;
        }
        match w.as_str() {
            "AS" => self.seen_as = true,
            "BEGIN" => {
                self.seen_as = true;
                self.entered = true;
                self.depth += 1;
            }
            "CASE" if self.depth > 0 => self.depth += 1,
            "END" if self.depth > 0 => self.depth -= 1,
            _ => {}
        }
    }

    fn can_split(&self) -> bool {
        !self.psql || !self.seen_as || (self.entered && self.depth == 0)
    }
}

/// `SET TERM <nuevo> <actual>` desde justo después de `SET` → (nuevo separador, byte siguiente).
fn set_term(sql: &str, after_set: usize, term: &str) -> Option<(String, usize)> {
    let rest = &sql[after_set..];
    let r = rest.trim_start();
    if r.len() < 5 || !r[..4].eq_ignore_ascii_case("TERM") || !r[4..].starts_with(char::is_whitespace) {
        return None;
    }
    let r = r[4..].trim_start();
    let new: String = r.chars().take_while(|c| !c.is_whitespace()).collect();
    let new = new.strip_suffix(term).filter(|n| !n.is_empty()).map(str::to_string).unwrap_or(new);
    if new.is_empty() {
        return None;
    }
    let after_new = &r[new.len()..];
    let tail = after_new.trim_start();
    let tail = tail.strip_prefix(term).unwrap_or(tail);
    Some((new, sql.len() - tail.len()))
}

fn push(out: &mut Vec<Statement>, sql: &str, from: usize, to: usize) {
    let seg = &sql[from..to];
    let text = seg.trim();
    if next_token(text, 0).is_some() {
        out.push(Statement { text: text.to_string(), start: from + seg.len() - seg.trim_start().len() });
    }
}

pub fn split(sql: &str) -> Vec<Statement> {
    let mut out = Vec::new();
    let mut term = ";".to_string();
    let (mut from, mut i) = (0, 0);
    let mut st = State::default();
    while let Some(tk) = next_token(sql, i) {
        if st.count == 0 && tk.is(sql, "SET") {
            if let Some((new_term, end)) = set_term(sql, tk.end, &term) {
                term = new_term;
                (i, from) = (end, end);
                continue;
            }
        }
        let terminator = matches!(tk.kind, Kind::Sym | Kind::Word) && sql[tk.start..].starts_with(term.as_str());
        if terminator && st.can_split() {
            push(&mut out, sql, from, tk.start);
            i = tk.start + term.len();
            from = i;
            st = State::default();
            continue;
        }
        st.feed(&tk, sql, term == ";");
        i = tk.end;
    }
    push(&mut out, sql, from, sql.len());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(sql: &str) -> Vec<String> {
        split(sql).into_iter().map(|s| s.text).collect()
    }

    #[test]
    fn separa_por_punto_y_coma() {
        assert_eq!(texts("select 1 from rdb$database; select ';' from t;\n-- fin"), vec!["select 1 from rdb$database", "select ';' from t"]);
        assert_eq!(split("  select 1;  select 2")[1].start, 13);
    }

    #[test]
    fn respeta_bloques_psql() {
        let sql = "execute block returns (n int) as declare x int; begin x = 1; if (x = 1) then begin n = case when x = 1 then 2 else 3 end; end suspend; end;\nselect 1 from rdb$database;";
        let t = texts(sql);
        assert_eq!(t.len(), 2, "{t:?}");
        assert!(t[0].ends_with("suspend; end"));
        assert_eq!(texts("alter trigger t inactive; select 1 from rdb$database").len(), 2);
        assert_eq!(texts("create function f returns int as begin return 1; end; select 1 from rdb$database").len(), 2);
    }

    #[test]
    fn set_term_como_isql() {
        let sql = "SET TERM ^ ;\ncreate procedure p as begin end^\nexecute block as begin end^\nSET TERM ; ^\nselect 1 from rdb$database;";
        assert_eq!(
            texts(sql),
            vec!["create procedure p as begin end", "execute block as begin end", "select 1 from rdb$database"]
        );
    }
}
