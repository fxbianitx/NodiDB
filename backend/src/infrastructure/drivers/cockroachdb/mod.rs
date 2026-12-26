//! CockroachDB: habla el protocolo de PostgreSQL, así que usa el driver `postgres` tal cual (con su candado de
//! solo lectura: cada sentencia del editor en su propia transacción READ ONLY). Solo cambia el puerto por defecto.

#[cfg(test)]
mod tests;

use std::sync::Arc;
use std::time::Instant;

use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use super::postgres::PostgresDriver;
use crate::modules::query::dtos::RunQueryRequest;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};

pub struct CockroachDriver;

#[async_trait]
impl DbDriver for CockroachDriver {
    fn default_port(&self) -> Option<u16> {
        Some(26257)
    }

    /// Se anuncia como PostgreSQL 13: la versión real sale de `version()` («CockroachDB CCL v25.2…»).
    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let s = PostgresDriver.open(cfg.clone()).await?;
        let req = RunQueryRequest { database: String::new(), sql: "select version()".into(), limit: Some(1), offset: 0, timeout_sec: None };
        let r = s.run(&req, CancellationToken::new()).await;
        s.close().await;
        let full = r?.first().and_then(|r| r.rows.first()).and_then(|row| row[0].as_str().map(str::to_string)).unwrap_or_default();
        // «CockroachDB CCL v25.2.4 (x86_64-pc-linux-gnu, …)» → «CockroachDB CCL v25.2.4».
        let version = full.split(" (").next().unwrap_or(&full).to_string();
        Ok(ServerInfo { version, latency_ms: started.elapsed().as_millis() as u64 })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        PostgresDriver.open(cfg).await
    }
}
