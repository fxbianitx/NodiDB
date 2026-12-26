//! Driver de PostgreSQL (tokio-postgres). Un pool por base de datos dentro de la misma sesión, porque en
//! PostgreSQL cada conexión pertenece a una sola base y el explorador permite cambiar de base.

mod catalog;
mod ddl;
mod client_key;
mod config;
mod edit;
mod estimate;
mod errors;
mod notices;
mod pgpass;
mod run;
mod table_data;
mod values;

#[cfg(test)]
pub(super) mod tests;
#[cfg(test)]
mod lock_tests;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use async_trait::async_trait;
use futures_util::future::BoxFuture;
use deadpool_postgres::{Hook, HookError, Manager, ManagerConfig, Object, Pool, RecyclingMethod};
use notices::{NoticeConnect, NoticeHub};
use postgres_native_tls::MakeTlsConnector;
use tokio_util::sync::CancellationToken;

use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::cells::json_text;
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, ServerInfo};
use crate::modules::shared::i18n::t;
use errors::{pg_error, pool_error};
use super::liveness::{Pulse, CANCEL_GRACE};

/// Conexiones simultáneas por base (explorador + consultas en paralelo).
const POOL_SIZE: usize = 4;
const DEFAULT_QUERY_TIMEOUT_SEC: u64 = 0;

pub struct PostgresDriver;

#[async_trait]
impl DbDriver for PostgresDriver {
    fn default_port(&self) -> Option<u16> {
        Some(config::DEFAULT_PORT)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let pg = config::pg_config(cfg, "")?;
        let (client, connection) = pg.connect(config::tls(cfg)?).await.map_err(pg_error)?;
        let task = tokio::spawn(connection);
        let version: String = client.query_one("SHOW server_version", &[]).await.map_err(pg_error)?.get(0);
        let latency_ms = started.elapsed().as_millis() as u64;
        drop(client);
        task.abort();
        Ok(ServerInfo { version: format!("PostgreSQL {}", version.split_whitespace().next().unwrap_or(&version)), latency_ms })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let session = PgSession { tls: config::tls(&cfg)?, cfg, pools: Mutex::new(HashMap::new()), notices: Arc::default(), pulse: Arc::default() };
        // Comprueba ya la conexión: si falla, el usuario lo ve al pulsar «Conectar».
        let _ = session.client("").await?;
        Ok(Arc::new(session))
    }
}

/// Cierra la conexión en vez de devolverla al pool. PostgreSQL atiende la orden de cancelar por su cuenta y sin
/// avisar: si la consulta acababa de terminar, pararía a la siguiente que usara esta conexión.
fn discard(obj: Object) {
    drop(Object::take(obj));
}

pub struct PgSession {
    cfg: ConnectConfig,
    tls: MakeTlsConnector,
    pools: Mutex<HashMap<String, Pool>>,
    notices: Arc<NoticeHub>,
    pulse: Arc<Pulse>,
}

impl PgSession {
    fn pool(&self, database: &str) -> Result<Pool, AppError> {
        let db = if database.is_empty() { config::default_database(&self.cfg) } else { database.to_string() };
        let mut pools = self.pools.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(pool) = pools.get(&db) {
            return Ok(pool.clone());
        }
        let manager = Manager::from_connect(
            config::pg_config(&self.cfg, &db)?,
            NoticeConnect { tls: self.tls.clone(), hub: self.notices.clone() },
            ManagerConfig { recycling_method: RecyclingMethod::Fast },
        );
        let pulse = self.pulse.clone();
        let alive = Hook::async_fn(move |client: &mut deadpool_postgres::ClientWrapper, metrics| {
            let pulse = pulse.clone();
            let idle = metrics.last_used();
            Box::pin(async move {
                if pulse.usable(idle, client.simple_query("")).await { Ok(()) } else { Err(HookError::message("idle connection lost")) }
            })
        });
        let pool = Pool::builder(manager)
            .max_size(POOL_SIZE)
            .pre_recycle(alive)
            .build()
            .map_err(|e| AppError::new(t!("driver.couldntCreateTheConnectionPool", e = e)))?;
        pools.insert(db, pool.clone());
        Ok(pool)
    }

    async fn client(&self, database: &str) -> Result<Object, AppError> {
        self.pool(database)?.get().await.map_err(pool_error)
    }

    /// Lectura del visor de tabla, con el tiempo máximo de la conexión. Al cancelar, para en el servidor.
    async fn viewer<T: Send>(
        &self,
        database: &str,
        cancel: CancellationToken,
        read: impl for<'a> FnOnce(&'a mut tokio_postgres::Client) -> BoxFuture<'a, Result<T, AppError>> + Send,
    ) -> Result<T, AppError> {
        let mut obj = self.client(database).await?;
        let token = obj.cancel_token();
        run::set_timeout(&obj, self.query_timeout()).await?;
        {
            let fut = read(&mut obj);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => return r,
                _ = cancel.cancelled() => {
                    self.cancel(&token).await;
                    let _ = tokio::time::timeout(CANCEL_GRACE, fut).await;
                }
            }
        }
        discard(obj);
        Err(AppError::cancelled())
    }

    /// Pide al servidor que pare la consulta, por una conexión aparte.
    async fn cancel(&self, token: &tokio_postgres::CancelToken) {
        let _ = tokio::time::timeout(CANCEL_GRACE, token.cancel_query(self.tls.clone())).await;
    }

    fn query_timeout(&self) -> u64 {
        if self.cfg.query_timeout_sec == 0 { DEFAULT_QUERY_TIMEOUT_SEC } else { self.cfg.query_timeout_sec }
    }
}

#[async_trait]
impl DbSession for PgSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        let c = self.client("").await?;
        catalog::databases(&c).await
    }

    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        let c = self.client(database).await?;
        catalog::schemas(&c).await
    }

    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        let c = self.client(database).await?;
        catalog::tables(&c, schema, None).await
    }

    async fn list_columns(&self, database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        let c = self.client(database).await?;
        catalog::columns(&c, schema, table).await
    }

    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        let c = self.client(database).await?;
        catalog::functions(&c, schema).await
    }

    async fn table_details(&self, database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let c = self.client(database).await?;
        Ok(TableDetails {
            summary: catalog::table(&c, schema, table).await?,
            columns: catalog::columns(&c, schema, table).await?,
            indexes: catalog::indexes(&c, schema, table).await?,
            relations_out: catalog::relations(&c, schema, table, true).await?,
            relations_in: catalog::relations(&c, schema, table, false).await?,
        })
    }

    async fn table_ddl(&self, database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        let c = self.client(database).await?;
        ddl::ddl(&c, schema, table).await
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let mut obj = self.client(&req.database).await?;
        let token = obj.cancel_token();
        let timeout = self.query_timeout();
        let notices = self.notices.clone();
        let outcome = {
            let fut = async {
                let client: &mut tokio_postgres::Client = &mut obj;
                let pid = notices::backend_pid(client).await.map_err(pg_error)?;
                run::run_statements(client, req, timeout, notices.mailbox(pid), self.cfg.read_only, self.cfg.engine == "cockroachdb").await
            };
            tokio::pin!(fut);
            tokio::select! {
                result = &mut fut => return result,
                _ = cancel.cancelled() => {
                    // Se para en el servidor y se espera a que la consulta termine con «canceling statement…».
                    self.cancel(&token).await;
                    // Si la red murió, no llegará nunca: se cierra la conexión y ya está.
                    tokio::time::timeout(CANCEL_GRACE, fut).await.unwrap_or_else(|_| Err(AppError::cancelled()))
                }
            }
        };
        discard(obj);
        outcome
    }

    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        let mut obj = self.client(database).await?;
        let token = obj.cancel_token();
        {
            let fut = async {
                let client: &mut tokio_postgres::Client = &mut obj;
                run::stream(client, sql, &cancel, sink).await
            };
            tokio::pin!(fut);
            tokio::select! {
                result = &mut fut => return result,
                _ = cancel.cancelled() => {
                    self.cancel(&token).await;
                    let _ = tokio::time::timeout(CANCEL_GRACE, fut).await;
                }
            }
        }
        discard(obj);
        Err(AppError::cancelled())
    }

    async fn estimate(&self, database: &str, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        let c = self.client(database).await?;
        if self.cfg.engine == "cockroachdb" {
            return estimate::estimate_cockroach(&c, sql).await;
        }
        estimate::estimate(&c, sql).await
    }

    fn quote_ident(&self, name: &str) -> String {
        catalog::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        catalog::literal(value)
    }

    fn quote_binary(&self, hex: &str) -> String {
        format!("'\\x{hex}'::bytea")
    }

    fn quote_text(&self, value: &str, data_type: &str) -> String {
        if matches!(data_type, "json" | "jsonb") { self.quote_literal(&json_text(&value.into())) } else { self.quote_literal(value) }
    }

    fn quote_nested(&self, value: &serde_json::Value, data_type: &str) -> String {
        let text = data_type.strip_suffix("[]").map(|elem| values::array_text(value, elem));
        self.quote_literal(&text.unwrap_or_else(|| value.to_string()))
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let req = req.clone();
        self.viewer(&req.database.clone(), cancel, move |c| Box::pin(async move { table_data::table_data(c, &req).await })).await
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let req = req.clone();
        self.viewer(&req.database.clone(), cancel, move |c| Box::pin(async move { table_data::table_count(c, &req, cap).await })).await
    }

    async fn connection_access(&self, database: &str) -> Result<ConnectionAccess, AppError> {
        let c = self.client(database).await?;
        edit::connection_access(&c, self.cfg.read_only).await
    }

    async fn table_access(&self, database: &str, schema: &str, table: &str) -> Result<TableAccess, AppError> {
        let c = self.client(database).await?;
        edit::table_access(&c, self.cfg.read_only, schema, table).await
    }

    async fn update_rows(&self, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        let mut obj = self.client(&req.database).await?;
        let client: &mut tokio_postgres::Client = &mut obj;
        edit::update_rows(client, self.cfg.read_only, self.query_timeout(), req).await
    }

    async fn close(&self) {
        for (_, pool) in self.pools.lock().unwrap_or_else(|e| e.into_inner()).drain() {
            pool.close();
        }
    }
}
