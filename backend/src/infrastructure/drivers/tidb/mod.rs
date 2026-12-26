//! TiDB: habla el protocolo de MySQL, así que usa el driver `mysql` tal cual (con su candado de solo lectura).
//! Solo cambia el puerto por defecto.

#[cfg(test)]
mod tests;

use std::sync::Arc;

use async_trait::async_trait;

use super::mysql::MySqlDriver;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, ServerInfo};

pub struct TidbDriver;

#[async_trait]
impl DbDriver for TidbDriver {
    fn default_port(&self) -> Option<u16> {
        Some(4000)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        MySqlDriver.test(cfg).await
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        MySqlDriver.open(cfg).await
    }
}
