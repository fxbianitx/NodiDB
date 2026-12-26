//! Driver de libSQL / Turso por HTTP (protocolo Hrana v3, `reqwest`). Sirve para Turso y para un `sqld` propio.
//!
//! Solo lectura: con el ajuste «Solo lectura», antes de ejecutar cada sentencia SQLite la analiza (`describe`,
//! `sqlite3_stmt_readonly`) y se rechaza si escribe; exportar y los agentes, siempre, y además dentro de una
//! subconsulta. El servidor ejecuta una sola sentencia por petición. Con Turso, un token de solo lectura
//! (`turso db tokens create --read-only`) lo impone además el propio servidor.

mod catalog;
mod client;
mod errors;
mod run;
mod session;
mod table_data;
mod values;

#[cfg(test)]
mod tests;

use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use reqwest::Url;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};
use crate::modules::shared::i18n::t;
use client::Client;
use errors::http_error;
use session::LibSqlSession;
use super::liveness::Http;

pub struct LibSqlDriver;

/// `libsql://base.turso.io` → `https://base.turso.io/`; `ws://` → `http://`; sin esquema: http en local, https fuera.
pub fn base_url(raw: &str) -> Result<Url, AppError> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err(AppError::new(t!("driver.enterTheDatabaseUrlLibsqlOr")).with_code("VALIDATION"));
    }
    let (scheme, rest) = match raw.split_once("://") {
        Some((s, r)) => (s.to_ascii_lowercase(), r),
        None => (String::new(), raw),
    };
    let scheme = match scheme.as_str() {
        "libsql" | "https" | "wss" => "https",
        "http" | "ws" => "http",
        "" if rest.starts_with("localhost") || rest.starts_with("127.") || rest.starts_with("[::1]") => "http",
        "" => "https",
        other => return Err(AppError::new(t!("driver.unsupportedUrlScheme", other = other)).with_code("VALIDATION")),
    };
    let mut url = Url::parse(&format!("{scheme}://{rest}")).map_err(|e| AppError::new(t!("driver.invalidUrl", e = e)).with_code("VALIDATION"))?;
    url.set_query(None);
    if !url.path().ends_with('/') {
        let path = format!("{}/", url.path());
        url.set_path(&path);
    }
    Ok(url)
}

fn client(cfg: &ConnectConfig) -> Result<Client, AppError> {
    let timeout = if cfg.connect_timeout_sec == 0 { 10 } else { cfg.connect_timeout_sec };
    let token = if cfg.auth_method == "none" { None } else { cfg.secrets.get("token").filter(|t| !t.is_empty()).cloned() };
    if cfg.auth_method == "token" && token.is_none() {
        return Err(AppError::new(t!("driver.theAccessTokenIsMissing")).with_code("VALIDATION"));
    }
    let http = Http::new(move || reqwest::Client::builder().connect_timeout(Duration::from_secs(timeout)).build()).map_err(http_error)?;
    Ok(Client { http, base: base_url(&cfg.host)?, token })
}

async fn version(c: &Client) -> Result<String, AppError> {
    let rows = c.fetch("SELECT sqlite_version()", &[]).await?;
    Ok(rows.first().and_then(|r| r[0]["value"].as_str()).unwrap_or_default().to_string())
}

#[async_trait]
impl DbDriver for LibSqlDriver {
    /// Va por URL (sin puerto aparte).
    fn default_port(&self) -> Option<u16> {
        None
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let v = version(&client(cfg)?).await?;
        Ok(ServerInfo { version: format!("libSQL (SQLite {v})"), latency_ms: started.elapsed().as_millis() as u64 })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let c = client(&cfg)?;
        version(&c).await?;
        let name = c.base.host_str().map(|h| h.split('.').next().unwrap_or(h).to_string()).unwrap_or_else(|| "main".into());
        Ok(Arc::new(LibSqlSession { client: c, name, read_only: cfg.read_only, timeout: cfg.query_timeout_sec }))
    }
}
