//! Decorador que añade el túnel SSH a cualquier driver de red, sin que el driver sepa nada de SSH:
//! abre el túnel, le pasa al driver la dirección local en `ConnectConfig.dial` y cierra el túnel con la sesión.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use crate::infrastructure::ssh::{SshTunnel, Target};
use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, ServerInfo};
use crate::modules::shared::i18n::t;

pub struct Tunneled {
    pub inner: Arc<dyn DbDriver>,
    /// `known_hosts` propio de NodiDB (huellas de servidores SSH aceptadas por primera vez).
    pub known_hosts: PathBuf,
}

impl Tunneled {
    async fn tunnel(&self, cfg: &ConnectConfig) -> Result<Option<(SshTunnel, ConnectConfig)>, AppError> {
        if !cfg.ssh.enabled {
            return Ok(None);
        }
        let Some(default_port) = self.inner.default_port() else {
            return Err(AppError::new(t!("driver.thisEngineDoesntConnectOverThe")).with_code("UNSUPPORTED"));
        };
        let target = Target {
            host: if cfg.host.is_empty() { "localhost".into() } else { cfg.host.clone() },
            port: if cfg.port == 0 { default_port } else { cfg.port },
        };
        let timeout = Duration::from_secs(if cfg.connect_timeout_sec == 0 { 15 } else { cfg.connect_timeout_sec });
        let tunnel = SshTunnel::open(&cfg.ssh, &cfg.secrets, target, &self.known_hosts, timeout).await?;
        let through = ConnectConfig { dial: Some(tunnel.local_addr()), ..cfg.clone() };
        Ok(Some((tunnel, through)))
    }
}

#[async_trait]
impl DbDriver for Tunneled {
    fn default_port(&self) -> Option<u16> {
        self.inner.default_port()
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        match self.tunnel(cfg).await? {
            None => self.inner.test(cfg).await,
            Some((tunnel, through)) => {
                let info = self.inner.test(&through).await;
                tunnel.close().await;
                info
            }
        }
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        match self.tunnel(&cfg).await? {
            None => self.inner.open(cfg).await,
            Some((tunnel, through)) => match self.inner.open(through).await {
                Ok(inner) => Ok(Arc::new(TunneledSession { inner, tunnel })),
                Err(e) => {
                    tunnel.close().await;
                    Err(e)
                }
            },
        }
    }
}

/// Sesión del driver + su túnel: se cierran juntos.
struct TunneledSession {
    inner: Arc<dyn DbSession>,
    tunnel: SshTunnel,
}

impl TunneledSession {
    /// Con el túnel caído, el driver solo dice que le cerraron la conexión: el motivo de verdad es el del túnel.
    fn explain<T>(&self, r: Result<T, AppError>) -> Result<T, AppError> {
        r.map_err(|e| if e.code.as_deref() == Some("CONNECTION") { self.tunnel.failure().unwrap_or(e) } else { e })
    }
}

#[async_trait]
impl DbSession for TunneledSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        self.explain(self.inner.list_databases().await)
    }
    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        self.explain(self.inner.list_schemas(database).await)
    }
    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        self.explain(self.inner.list_tables(database, schema).await)
    }
    async fn list_columns(&self, database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        self.explain(self.inner.list_columns(database, schema, table).await)
    }
    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        self.explain(self.inner.list_functions(database, schema).await)
    }
    async fn table_details(&self, database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        self.explain(self.inner.table_details(database, schema, table).await)
    }
    async fn schema_details(&self, database: &str, schema: &str) -> Result<Option<Vec<TableDetails>>, AppError> {
        self.explain(self.inner.schema_details(database, schema).await)
    }
    async fn table_ddl(&self, database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        self.explain(self.inner.table_ddl(database, schema, table).await)
    }
    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        self.explain(self.inner.run(req, cancel).await)
    }
    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        self.explain(self.inner.table_data(req, cancel).await)
    }
    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        self.explain(self.inner.table_count(req, cap, cancel).await)
    }
    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        self.explain(self.inner.stream(database, sql, cancel, sink).await)
    }
    async fn estimate(&self, database: &str, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        self.explain(self.inner.estimate(database, sql).await)
    }
    fn quote_ident(&self, name: &str) -> String {
        self.inner.quote_ident(name)
    }
    fn quote_literal(&self, value: &str) -> String {
        self.inner.quote_literal(value)
    }
    fn quote_binary(&self, hex: &str) -> String {
        self.inner.quote_binary(hex)
    }
    fn quote_bool(&self, value: bool) -> &'static str {
        self.inner.quote_bool(value)
    }
    fn quote_text(&self, value: &str, data_type: &str) -> String {
        self.inner.quote_text(value, data_type)
    }
    fn quote_nested(&self, value: &serde_json::Value, data_type: &str) -> String {
        self.inner.quote_nested(value, data_type)
    }
    async fn connection_access(&self, database: &str) -> Result<ConnectionAccess, AppError> {
        self.explain(self.inner.connection_access(database).await)
    }
    async fn table_access(&self, database: &str, schema: &str, table: &str) -> Result<TableAccess, AppError> {
        self.explain(self.inner.table_access(database, schema, table).await)
    }
    async fn update_rows(&self, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        self.explain(self.inner.update_rows(req).await)
    }
    async fn close(&self) {
        self.inner.close().await;
        self.tunnel.close().await;
    }
}
