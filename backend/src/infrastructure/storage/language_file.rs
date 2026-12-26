//! Idioma elegido en la interfaz (`language` en la carpeta de datos). Lo guarda la app y lo leen el arranque y el
//! puente `nodidb mcp`, que es otro proceso; por eso va en un archivo.

use std::path::Path;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, Lang};

const FILE: &str = "language";

/// Sin archivo (aún no se ha abierto la app con idiomas): español.
pub fn load(data: &Path) -> Lang {
    std::fs::read_to_string(data.join(FILE)).map_or(Lang::Es, |code| Lang::parse(&code))
}

pub fn save(data: &Path, lang: Lang) -> Result<(), AppError> {
    std::fs::write(data.join(FILE), lang.code()).map_err(|e| AppError::new(t!("app.couldntSaveTheLanguage", e = e)).with_code("LOCAL_DATA"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guarda_y_lee_el_idioma() {
        let dir = std::env::temp_dir().join(format!("nodidb-lang-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(load(&dir), Lang::Es);
        save(&dir, Lang::En).unwrap();
        assert_eq!(load(&dir), Lang::En);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
