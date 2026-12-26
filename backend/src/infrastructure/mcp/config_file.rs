//! Archivo de configuración de un cliente MCP: leerlo sin romper nada y escribirlo de una vez, con copia previa.

use std::path::Path;

use serde_json::{Map, Value};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

fn io(path: &Path, e: impl std::fmt::Display) -> AppError {
    AppError::new(t!("agents.couldntUse", path = path.display(), e = e))
}

/// Contenido del archivo (objeto vacío si no existe). Un archivo que no es JSON no se toca.
pub fn read(path: &Path) -> Result<Map<String, Value>, AppError> {
    let text = match std::fs::read_to_string(path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Map::new()),
        Err(e) => return Err(io(path, e)),
    };
    if text.trim().is_empty() {
        return Ok(Map::new());
    }
    match serde_json::from_str::<Value>(&text) {
        Ok(Value::Object(m)) => Ok(m),
        _ => Err(AppError::new(t!("agents.isntPlainJsonDoesItHave", path = path.display())).with_code("CLIENT_CONFIG")),
    }
}

/// Escribe en un temporal y lo renombra: el archivo nunca queda a medias. Conserva los permisos.
pub fn write(path: &Path, data: &Map<String, Value>) -> Result<(), AppError> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| io(path, e))?;
    }
    let backup = path.with_extension(format!("{}.nodidb.bak", path.extension().and_then(|e| e.to_str()).unwrap_or("json")));
    if path.exists() && !backup.exists() {
        std::fs::copy(path, &backup).map_err(|e| io(&backup, e))?;
    }
    let text = serde_json::to_string_pretty(data).map_err(|e| io(path, e))? + "\n";
    let tmp = path.with_extension("nodidb.tmp");
    std::fs::write(&tmp, text).map_err(|e| io(&tmp, e))?;
    if let Ok(meta) = std::fs::metadata(path) {
        let _ = std::fs::set_permissions(&tmp, meta.permissions());
    }
    std::fs::rename(&tmp, path).map_err(|e| io(path, e))
}
