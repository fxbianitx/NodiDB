//! Archivo de contraseñas de PostgreSQL (`~/.pgpass`, `%APPDATA%\postgresql\pgpass.conf` en Windows, o
//! `PGPASSFILE`), con las mismas reglas que psql:
//! líneas `host:puerto:base:usuario:contraseña`, `*` como comodín, `\` para escapar `:` y `\`,
//! y gana la primera línea que coincide.

use std::path::{Path, PathBuf};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, Text};

/// Ruta del archivo: `PGPASSFILE` si está definida; si no, la de psql en cada sistema.
pub fn path() -> Option<PathBuf> {
    if let Some(p) = std::env::var_os("PGPASSFILE").filter(|p| !p.is_empty()) {
        return Some(PathBuf::from(p));
    }
    if cfg!(windows) {
        return std::env::var_os("APPDATA").map(|a| Path::new(&a).join("postgresql").join("pgpass.conf"));
    }
    std::env::var_os("HOME").map(|h| Path::new(&h).join(".pgpass"))
}

/// Busca la contraseña para la conexión. Error claro si el archivo falta, es inseguro o no hay línea.
pub fn lookup(host: &str, port: u16, database: &str, user: &str) -> Result<String, AppError> {
    let file = path().ok_or_else(|| err(t!("driver.couldntFindTheUserFolderTo")))?;
    let shown = file.display();
    let text = std::fs::read_to_string(&file).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => err(t!("driver.doesntExistCreateItOrUse", shown = shown)),
        _ => err(t!("driver.couldntRead2", shown = shown, e = e)),
    })?;
    check_permissions(&file)?;
    find(&text, host, port, database, user).ok_or_else(|| {
        err(t!("driver.hasNoLineFor", shown = shown, user = user, host = host, port = port, database = database))
    })
}

/// Como psql: si el grupo u otros pueden leerlo, se ignora (debe ser 0600).
#[cfg(unix)]
fn check_permissions(file: &Path) -> Result<(), AppError> {
    use std::os::unix::fs::PermissionsExt;
    let mode = std::fs::metadata(file).map(|m| m.permissions().mode()).unwrap_or(0);
    if mode & 0o077 != 0 {
        return Err(err(t!("driver.hasPermissionsThatAreTooOpen", file = file.display())));
    }
    Ok(())
}

#[cfg(not(unix))]
fn check_permissions(_: &Path) -> Result<(), AppError> {
    Ok(())
}

fn err(msg: impl Into<Text>) -> AppError {
    AppError::new(msg).with_code("PGPASS")
}

/// Primera línea que coincide con los cuatro campos.
pub fn find(text: &str, host: &str, port: u16, database: &str, user: &str) -> Option<String> {
    let port = port.to_string();
    let wanted = [host, port.as_str(), database, user];
    text.lines()
        .map(|l| l.trim_end_matches('\r'))
        .filter(|l| !l.trim().is_empty() && !l.trim_start().starts_with('#'))
        .filter_map(split)
        .find(|f| f[..4].iter().zip(wanted).all(|(pat, val)| matches(pat, val)))
        .map(|f| f[4].clone())
}

fn matches(pattern: &str, value: &str) -> bool {
    pattern == "*" || pattern == value || (pattern == "localhost" && value.is_empty())
}

/// Parte una línea en sus cinco campos respetando los escapes. La contraseña se queda con el resto.
fn split(line: &str) -> Option<Vec<String>> {
    let mut fields = vec![String::new()];
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => fields.last_mut()?.push(chars.next().unwrap_or('\\')),
            ':' if fields.len() < 5 => fields.push(String::new()),
            c => fields.last_mut()?.push(c),
        }
    }
    (fields.len() == 5).then_some(fields)
}

#[cfg(test)]
mod tests {
    use super::find;

    const FILE: &str = "# comentario\n\
        db.example.com:5432:ventas:ana:secreta\n\
        localhost:5433:*:dev:dev\\:123\n\
        *:*:*:admin:a\\\\b:c\n";

    #[test]
    fn coincide_campos_y_comodines() {
        assert_eq!(find(FILE, "db.example.com", 5432, "ventas", "ana").as_deref(), Some("secreta"));
        assert_eq!(find(FILE, "localhost", 5433, "tienda", "dev").as_deref(), Some("dev:123"));
        assert_eq!(find(FILE, "otro", 1, "x", "admin").as_deref(), Some("a\\b:c"));
        assert_eq!(find(FILE, "db.example.com", 5433, "ventas", "ana"), None);
    }

    #[test]
    fn ignora_lineas_incompletas() {
        assert_eq!(find("host:5432:db:user\n", "host", 5432, "db", "user"), None);
    }
}
