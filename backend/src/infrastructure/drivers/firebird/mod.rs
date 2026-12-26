//! Driver de Firebird (crate `rsfbclient` en Rust puro: no hace falta instalar el cliente de Firebird). Dos
//! conexiones por sesión (explorador y consultas). El protocolo se cifra siempre que el servidor lo admite (SRP + ARC4).
//!
//! Solo lectura (lo impone el propio motor): cada sentencia va en una transacción `READ ONLY`, que bloquea DML,
//! DDL, COMMIT y las transacciones autónomas. Lo que se escapa (las secuencias) lo frena `guard`.

mod catalog;
mod errors;
mod guard;
mod jobs;
mod lexer;
mod routines;
mod run;
mod session;
mod split;
mod table_data;
mod values;

#[cfg(test)]
mod tests;
#[cfg(test)]
mod tests_guard;

use std::net::{TcpStream, ToSocketAddrs};
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use rsfbclient::prelude::*;
use rsfbclient::{charset, Charset, SimpleConnection};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};
use crate::modules::shared::i18n::t;
use errors::fb_error;
use session::{FirebirdSession, Slot};

pub struct FirebirdDriver;

const DEFAULT_PORT: u16 = 3050;

fn join_error(e: tokio::task::JoinError) -> AppError {
    AppError::new(t!("driver.internalErrorWhileUsingFirebird", e = e))
}

fn charset_of(name: Option<&str>) -> Result<Charset, AppError> {
    let key = name.unwrap_or("UTF8").to_ascii_uppercase().replace(['-', '_', ' '], "");
    Ok(match key.as_str() {
        "UTF8" | "UNICODEFSS" => charset::UTF_8,
        "ISO88591" | "LATIN1" => charset::ISO_8859_1,
        "ISO88592" => charset::ISO_8859_2,
        "ISO88597" => charset::ISO_8859_7,
        "WIN1250" => charset::WIN_1250,
        "WIN1251" => charset::WIN_1251,
        "WIN1252" => charset::WIN_1252,
        "WIN1253" => charset::WIN_1253,
        "WIN1254" => charset::WIN_1254,
        "WIN1256" => charset::WIN_1256,
        "WIN1257" => charset::WIN_1257,
        "WIN1258" => charset::WIN_1258,
        "ASCII" => charset::ASCII,
        "KOI8R" => charset::KOI8_R,
        "KOI8U" => charset::KOI8_U,
        _ => {
            return Err(AppError::new(t!("driver.unsupportedCharacterSetUseUtf8Win1252", charset = name.unwrap_or_default())).with_code("VALIDATION"))
        }
    })
}

/// Lo necesario para abrir una conexión, ya resuelto desde el formulario.
#[derive(Clone)]
struct Target {
    host: String,
    port: u16,
    database: String,
    user: String,
    pass: String,
    role: Option<String>,
    charset: Charset,
    connect_timeout: Duration,
    read_only: bool,
}

impl Target {
    fn from(cfg: &ConnectConfig) -> Result<Self, AppError> {
        if cfg.database.trim().is_empty() {
            return Err(AppError::new(t!("driver.enterTheDatabasesPathOrAlias")).with_code("VALIDATION"));
        }
        let (host, port) = match cfg.dial {
            Some(dial) => (dial.ip().to_string(), dial.port()),
            None => (if cfg.host.is_empty() { "localhost".into() } else { cfg.host.clone() }, if cfg.port == 0 { DEFAULT_PORT } else { cfg.port }),
        };
        Ok(Self {
            host,
            port,
            database: cfg.database.trim().to_string(),
            user: if cfg.user.is_empty() { "SYSDBA".into() } else { cfg.user.clone() },
            pass: cfg.secrets.get("password").cloned().unwrap_or_default(),
            role: cfg.param_str("auth.role").map(str::to_string),
            charset: charset_of(cfg.param_str("opt.charset"))?,
            connect_timeout: Duration::from_secs(cfg.connect_timeout_sec.max(1)),
            read_only: cfg.read_only,
        })
    }

    /// Nombre corto de la base: el archivo sin carpeta ni extensión (o el alias).
    fn name(&self) -> String {
        let last = self.database.rsplit(['/', '\\', ':']).next().unwrap_or(&self.database);
        last.strip_suffix(".fdb").or_else(|| last.strip_suffix(".FDB")).unwrap_or(last).to_string()
    }

    /// Conecta (bloqueante). Primero prueba el puerto con tiempo máximo: el crate no lo tiene.
    fn connect(&self) -> Result<SimpleConnection, AppError> {
        let unreachable = |e: std::io::Error| {
            AppError::new(t!("driver.couldntConnectTo", host = self.host, port = self.port, e = e)).with_code("CONNECTION")
        };
        let addr = (self.host.as_str(), self.port).to_socket_addrs().map_err(unreachable)?.next();
        let addr = addr.ok_or_else(|| unreachable(std::io::ErrorKind::NotFound.into()))?;
        TcpStream::connect_timeout(&addr, self.connect_timeout).map_err(unreachable)?;
        let mut b = rsfbclient::builder_pure_rust();
        b.host(addr.ip().to_string())
            .port(self.port)
            .db_name(self.database.as_str())
            .user(self.user.as_str())
            .pass(self.pass.as_str())
            .charset(self.charset.clone())
            .transaction(run::tx_conf(self.read_only));
        if let Some(role) = &self.role {
            b.role(role.as_str());
        }
        Ok(b.connect().map_err(fb_error)?.into())
    }
}

/// Ejecuta `f` en un hilo aparte con el tiempo máximo de conexión.
async fn blocking<T: Send + 'static>(limit: Duration, f: impl FnOnce() -> Result<T, AppError> + Send + 'static) -> Result<T, AppError> {
    match tokio::time::timeout(limit + Duration::from_secs(5), tokio::task::spawn_blocking(f)).await {
        Ok(r) => r.map_err(join_error)?,
        Err(_) => Err(AppError::new(t!("driver.firebirdDidntRespondInTimeWhen")).with_code("TIMEOUT")),
    }
}

#[async_trait]
impl DbDriver for FirebirdDriver {
    fn default_port(&self) -> Option<u16> {
        Some(DEFAULT_PORT)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let target = Target::from(cfg)?;
        blocking(target.connect_timeout, move || {
            let started = Instant::now();
            let mut c = target.connect()?;
            let version: Option<(String,)> = c
                .query_first("SELECT rdb$get_context('SYSTEM', 'ENGINE_VERSION') FROM rdb$database", ())
                .map_err(fb_error)?;
            let latency_ms = started.elapsed().as_millis() as u64;
            let _ = c.close();
            Ok(ServerInfo { version: format!("Firebird {}", version.map(|v| v.0).unwrap_or_default()), latency_ms })
        })
        .await
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let target = Target::from(&cfg)?;
        let timeout = cfg.query_timeout_sec;
        blocking(target.connect_timeout, move || {
            let meta = target.connect()?;
            let query = target.connect()?;
            Ok(Arc::new(FirebirdSession {
                name: target.name(),
                meta: Slot::new(meta, target.clone()),
                query: Slot::new(query, target.clone()),
                timeout,
                read_only: target.read_only,
            }) as Arc<dyn DbSession>)
        })
        .await
    }
}
