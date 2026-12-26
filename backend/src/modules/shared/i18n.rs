//! Textos del backend en los idiomas de la app. El catálogo (`backend/messages/<idioma>.json`) es el mismo que usa
//! React: los errores viajan con su clave y sus parámetros y el texto lo pone el frontend. Aquí se redactan para
//! lo que no pasa por la interfaz: los agentes de IA, los avisos y el puente `nodidb mcp`.
//!
//! Lo que dice el servidor de base de datos no se traduce: va tal cual, sin clave.

use std::collections::HashMap;
use std::fmt;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::OnceLock;

type Catalog = HashMap<String, String>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lang {
    Es,
    En,
}

impl Lang {
    /// Código del frontend (`es`, `en`); cualquier otro es español, el idioma original de la app.
    pub fn parse(code: &str) -> Self {
        if code.trim() == "en" { Self::En } else { Self::Es }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::Es => "es",
            Self::En => "en",
        }
    }

    fn catalog(self) -> &'static Catalog {
        static ES: OnceLock<Catalog> = OnceLock::new();
        static EN: OnceLock<Catalog> = OnceLock::new();
        let load = |json: &str| serde_json::from_str(json).expect("catálogo de textos válido (lo comprueba un test)");
        match self {
            Self::Es => ES.get_or_init(|| load(include_str!("../../../messages/es.json"))),
            Self::En => EN.get_or_init(|| load(include_str!("../../../messages/en.json"))),
        }
    }
}

static CURRENT: AtomicU8 = AtomicU8::new(0);

/// Idioma de la interfaz (lo manda el frontend al arrancar y al cambiarlo).
pub fn set_language(lang: Lang) {
    CURRENT.store(lang as u8, Ordering::Relaxed);
}

pub fn language() -> Lang {
    if CURRENT.load(Ordering::Relaxed) == Lang::En as u8 { Lang::En } else { Lang::Es }
}

/// Texto de una clave con sus parámetros (`{nombre}`). Una clave que falte se ve tal cual.
pub fn render(lang: Lang, key: &str, params: &[(&'static str, String)]) -> String {
    let mut rest = lang.catalog().get(key).map_or(key, String::as_str);
    let mut out = String::with_capacity(rest.len());
    while let Some(open) = rest.find('{') {
        let Some(len) = rest[open..].find('}') else { break };
        let name = &rest[open + 1..open + len];
        out.push_str(&rest[..open]);
        match params.iter().find(|(n, _)| *n == name) {
            Some((_, value)) => out.push_str(value),
            None => out.push_str(&rest[open..=open + len]),
        }
        rest = &rest[open + len + 1..];
    }
    out + rest
}

/// Mensaje para el usuario: propio de NodiDB (con clave, traducible) o ajeno (solo texto).
#[derive(Debug, Clone)]
pub struct Text {
    pub key: Option<&'static str>,
    pub params: Vec<(&'static str, String)>,
    /// En el idioma actual.
    pub message: String,
}

impl Text {
    pub fn new(key: &'static str, params: Vec<(&'static str, String)>) -> Self {
        let params: Vec<_> = params.into_iter().map(|(name, value)| (name, without_os_code(value))).collect();
        Self { key: Some(key), message: render(language(), key, &params), params }
    }
}

/// «Connection refused (os error 61)» → «Connection refused»: el número es del sistema y cambia en cada uno.
pub fn without_os_code(mut value: String) -> String {
    while let Some(at) = value.find(" (os error ") {
        let Some(end) = value[at..].find(')') else { break };
        value.replace_range(at..=at + end, "");
    }
    value
}

impl fmt::Display for Text {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl From<String> for Text {
    fn from(message: String) -> Self {
        Self { key: None, params: Vec::new(), message }
    }
}

impl From<&str> for Text {
    fn from(message: &str) -> Self {
        message.to_string().into()
    }
}

/// Mensaje del catálogo: `t!("connections.notFound")`, `t!("ssh.timeout", host = host, secs = 5)`.
macro_rules! t {
    ($key:literal $(, $name:ident = $value:expr)* $(,)?) => {
        $crate::modules::shared::i18n::Text::new($key, vec![$((stringify!($name), $value.to_string())),*])
    };
}

/// Como `t!`, pero solo el texto en el idioma actual.
macro_rules! tr {
    ($($args:tt)*) => {
        $crate::modules::shared::i18n::t!($($args)*).message
    };
}

pub(crate) use {t, tr};

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::path::Path;

    use super::*;

    #[test]
    fn sin_el_numero_de_error_del_sistema() {
        assert_eq!(without_os_code("Connection refused (os error 61)".into()), "Connection refused");
        assert_eq!(without_os_code("a (os error 2): b (os error 10061)".into()), "a: b");
        assert_eq!(without_os_code("(os error".into()), "(os error");
    }

    /// `{nombre}` de un texto.
    fn names(text: &str) -> BTreeSet<&str> {
        text.split('{').skip(1).filter_map(|p| p.split_once('}')).map(|(n, _)| n).collect()
    }

    /// Llamadas a `t!("clave", …)` y `tr!("clave", …)`: la clave y lo que sigue (no `format!("…")` ni `assert!("…")`).
    fn calls(source: &str) -> impl Iterator<Item = (&str, &str)> {
        source.match_indices("!(\"").filter_map(move |(at, open)| {
            let before = source[..at].rsplit(|c: char| !c.is_alphanumeric() && c != '_').next();
            matches!(before, Some("t" | "tr")).then(|| source[at + open.len()..].split_once('"').unwrap())
        })
    }

    fn sources(dir: &Path, out: &mut Vec<String>) {
        for entry in std::fs::read_dir(dir).unwrap().flatten() {
            let path = entry.path();
            if path.is_dir() {
                sources(&path, out);
            } else if path.extension().is_some_and(|e| e == "rs") && !path.ends_with("shared/i18n.rs") {
                out.push(std::fs::read_to_string(path).unwrap());
            }
        }
    }

    #[test]
    fn los_dos_idiomas_tienen_las_mismas_claves_y_parametros() {
        let (es, en) = (Lang::Es.catalog(), Lang::En.catalog());
        assert_eq!(es.keys().collect::<BTreeSet<_>>(), en.keys().collect::<BTreeSet<_>>());
        for (key, text) in es {
            assert_eq!(names(text), names(&en[key]), "parámetros de {key}");
        }
    }

    #[test]
    fn el_codigo_solo_usa_claves_del_catalogo() {
        let mut files = Vec::new();
        sources(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
        let mut used = BTreeSet::new();
        for (key, rest) in files.iter().flat_map(|f| calls(f)) {
            let text = Lang::Es.catalog().get(key).unwrap_or_else(|| panic!("falta la clave {key}"));
            for name in names(text) {
                assert!(rest.contains(&format!("{name} = ")), "{key}: falta el parámetro {name}");
            }
            used.insert(key.to_string());
        }
        let unused: Vec<_> = Lang::Es.catalog().keys().filter(|k| !used.contains(*k)).collect();
        assert!(unused.is_empty(), "claves sin usar: {unused:?}");
    }

    #[test]
    fn rellena_parametros_sin_tocar_lo_que_traen() {
        let params = [("path", "{e}".to_string()), ("e", "x".to_string())];
        assert_eq!(render(Lang::Es, "driver.couldntRead", &params), "No se pudo leer «{e}»: x");
        assert_eq!(render(Lang::En, "driver.couldntRead", &params), "Couldn’t read “{e}”: x");
        assert_eq!(render(Lang::En, "no.existe", &[]), "no.existe");
    }
}
