//! Driver de DuckDB (crate `duckdb`, motor incluido en el binario). Un archivo = una base; dos conexiones a la
//! misma instancia (explorador y consultas), como en SQLite. El crate es síncrono: todo va en `spawn_blocking`.
//!
//! Solo lectura (lo impone el propio motor, el SQL no puede quitarlo): la base se abre en `READ_ONLY`, sin
//! acceso a archivos externos (nada de `COPY … TO`, `ATTACH` ni extensiones) y con la configuración bloqueada.
//! Además, ver `guard`: nunca se prepara más de una sentencia y exportar solo admite consultas de lectura.

mod catalog;
mod errors;
mod guard;
mod run;
mod session;
mod table_data;
mod values;

#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use ::duckdb::{AccessMode, Config, Connection};
use async_trait::async_trait;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};
use crate::modules::shared::i18n::t;
use errors::duckdb_error;
use session::DuckDbSession;

pub struct DuckDbDriver;

/// `~/…` (o `~\…` en Windows) → carpeta del usuario.
fn expand(path: &str) -> PathBuf {
    match path.strip_prefix("~/").or_else(|| path.strip_prefix("~\\")) {
        Some(rest) => std::env::var_os("HOME")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(PathBuf::from)
            .unwrap_or_default()
            .join(rest),
        None => PathBuf::from(path),
    }
}

fn check(cfg: &ConnectConfig) -> Result<PathBuf, AppError> {
    if cfg.file_path.is_empty() {
        return Err(AppError::new(t!("driver.chooseTheDatabaseFile")).with_code("VALIDATION"));
    }
    let path = expand(&cfg.file_path);
    if !path.is_file() {
        return Err(AppError::new(t!("driver.theFileDoesntExist", path = path.display())).with_code("NOT_FOUND"));
    }
    Ok(path)
}

/// Abre sin crear el archivo (ya se comprobó que existe).
fn open_connection(path: &PathBuf, read_only: bool) -> Result<Connection, AppError> {
    let mut config = Config::default().enable_autoload_extension(false).map_err(duckdb_error)?;
    if read_only {
        config = config
            .access_mode(AccessMode::ReadOnly)
            .and_then(|c| c.enable_external_access(false))
            .and_then(|c| c.with("autoinstall_known_extensions", "false"))
            .and_then(|c| c.with("lock_configuration", "true"))
            .map_err(duckdb_error)?;
    }
    Connection::open_with_flags(path, config).map_err(|e| {
        let mut err = duckdb_error(e);
        if err.message.contains("not a valid DuckDB database file") {
            let message = err.message.clone();
            err = err.with_text(t!("driver.theFileIsntAValidDuckDB", message = message));
        }
        err
    })
}

fn join_error(e: tokio::task::JoinError) -> AppError {
    AppError::new(t!("driver.internalErrorWhileUsingDuckDB", e = e))
}

#[async_trait]
impl DbDriver for DuckDbDriver {
    fn default_port(&self) -> Option<u16> {
        None
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let path = check(cfg)?;
        let read_only = cfg.read_only;
        tokio::task::spawn_blocking(move || {
            let started = Instant::now();
            let c = open_connection(&path, read_only)?;
            let version: String = c.query_row("SELECT version()", [], |r| r.get(0)).map_err(duckdb_error)?;
            Ok(ServerInfo { version: format!("DuckDB {version}"), latency_ms: started.elapsed().as_millis() as u64 })
        })
        .await
        .map_err(join_error)?
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let path = check(&cfg)?;
        let read_only = cfg.read_only;
        let timeout = cfg.query_timeout_sec;
        tokio::task::spawn_blocking(move || {
            let meta = open_connection(&path, read_only)?;
            let query = meta.try_clone().map_err(duckdb_error)?;
            let name = catalog::database_name(&meta)?;
            Ok(Arc::new(DuckDbSession {
                name,
                interrupt: query.interrupt_handle(),
                meta: Arc::new(Mutex::new(meta)),
                query: Arc::new(Mutex::new(query)),
                timeout,
                read_only,
            }) as Arc<dyn DbSession>)
        })
        .await
        .map_err(join_error)?
    }
}
