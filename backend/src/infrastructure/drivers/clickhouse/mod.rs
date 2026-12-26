//! Driver de ClickHouse por su interfaz HTTP (`reqwest`): resultados dinámicos en JSON, una sentencia por petición.
//!
//! Solo lectura (lo impone el servidor, el SQL no puede quitarlo): con el ajuste «Solo lectura» cada petición
//! del usuario va con `readonly=1`; exportar y los agentes, siempre, y además dentro de una subconsulta (ver `run`).

mod catalog;
mod client;
mod errors;
mod run;
mod session;
mod table_data;
mod values;

#[cfg(test)]
mod tests;

use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use reqwest::Url;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};
use crate::modules::shared::i18n::t;
use client::{Auth, Client, Query};
use errors::http_error;
use session::ClickHouseSession;
use super::liveness::Http;

pub struct ClickHouseDriver;

fn https(cfg: &ConnectConfig) -> bool {
    !matches!(cfg.ssl.mode.as_str(), "" | "off" | "disabled" | "disable")
}

fn client(cfg: &ConnectConfig) -> Result<Client, AppError> {
    if cfg.param_str("opt.protocol") == Some("native") {
        return Err(AppError::new(t!("driver.clickHousesNativeProtocolIsntAvailableYet")).with_code("UNSUPPORTED"));
    }
    let tls = https(cfg);
    let host = if cfg.host.is_empty() { "localhost".to_string() } else { cfg.host.clone() };
    let port = if cfg.port == 0 { if tls { 8443 } else { 8123 } } else { cfg.port };
    let timeout = if cfg.connect_timeout_sec == 0 { 10 } else { cfg.connect_timeout_sec };
    let ca = if tls && !cfg.ssl.ca_path.is_empty() {
        let pem = std::fs::read(&cfg.ssl.ca_path)
            .map_err(|e| AppError::new(t!("driver.couldntReadTheCaCertificate", ca_path = cfg.ssl.ca_path, e = e)).with_code("VALIDATION"))?;
        Some(reqwest::Certificate::from_pem(&pem).map_err(http_error)?)
    } else {
        None
    };
    // Por el túnel SSH: al puerto local, pero el certificado se sigue verificando con el nombre del servidor.
    let mut resolve = None;
    let url_host = match cfg.dial {
        Some(dial) if host.parse::<IpAddr>().is_ok() || host == "localhost" => dial.to_string(),
        Some(dial) => {
            resolve = Some((host.clone(), dial));
            format!("{host}:{port}")
        }
        None if host.contains(':') && host.parse::<IpAddr>().is_ok() => format!("[{host}]:{port}"),
        None => format!("{host}:{port}"),
    };
    let trust_any = tls && !cfg.ssl.reject_unauthorized;
    let http = Http::new(move || {
        let mut b = reqwest::Client::builder().connect_timeout(Duration::from_secs(timeout)).danger_accept_invalid_certs(trust_any);
        if let Some(ca) = &ca {
            b = b.add_root_certificate(ca.clone());
        }
        if let Some((host, dial)) = &resolve {
            b = b.resolve(host, *dial);
        }
        b.build()
    })
    .map_err(http_error)?;
    let url = Url::parse(&format!("{}://{url_host}/", if tls { "https" } else { "http" }))
        .map_err(|e| AppError::new(t!("driver.invalidAddress", e = e)).with_code("VALIDATION"))?;
    let auth = if cfg.auth_method == "jwt" {
        Auth::Token(cfg.secrets.get("token").cloned().unwrap_or_default())
    } else {
        Auth::Password {
            user: if cfg.user.is_empty() { "default".into() } else { cfg.user.clone() },
            password: cfg.secrets.get("password").cloned().unwrap_or_default(),
        }
    };
    Ok(Client { http, url, auth })
}

async fn version(c: &Client) -> Result<String, AppError> {
    let rows = c.fetch(&Query::new("SELECT version()", "").read_only()).await?;
    Ok(rows.first().and_then(|r| r[0].as_str()).unwrap_or_default().to_string())
}

#[async_trait]
impl DbDriver for ClickHouseDriver {
    fn default_port(&self) -> Option<u16> {
        Some(8123)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let v = version(&client(cfg)?).await?;
        Ok(ServerInfo { version: format!("ClickHouse {v}"), latency_ms: started.elapsed().as_millis() as u64 })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let c = client(&cfg)?;
        version(&c).await?;
        Ok(Arc::new(ClickHouseSession {
            client: Arc::new(c),
            database: if cfg.database.is_empty() { "default".into() } else { cfg.database.clone() },
            read_only: cfg.read_only,
            timeout: cfg.query_timeout_sec,
        }))
    }
}
