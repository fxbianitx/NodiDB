//! Driver de MySQL (mysql_async). Sirve también a MariaDB y TiDB, que hablan el mismo protocolo.
//! Un pool por base de datos dentro de la sesión: así cada conexión ya tiene su base por defecto y el
//! explorador puede cambiar de base.

mod bulk;
mod catalog;
mod config;
mod edit;
mod estimate;
mod errors;
mod lock;
mod run;
mod table_data;
mod values;

#[cfg(test)]
mod tests;
#[cfg(test)]
mod lock_tests;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use futures_util::future::BoxFuture;
use mysql_async::prelude::Queryable;
use mysql_async::{Conn, Opts, Pool};
use tokio_util::sync::CancellationToken;

use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::cells::json_text;
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, ServerInfo};
use crate::modules::shared::i18n::{t, tr};
use config::{Flavor, Tls};
use errors::{is_tls_unsupported, my_error};
use super::liveness::CANCEL_GRACE;

const DEFAULT_QUERY_TIMEOUT_SEC: u64 = 0;
const DEFAULT_CONNECT_TIMEOUT_SEC: u64 = 10;

pub struct MySqlDriver;

/// Abre una conexión suelta; con SSL `preferred`, si el servidor no admite TLS se reintenta sin él.
async fn connect(cfg: &ConnectConfig, database: &str) -> Result<(Conn, Tls), AppError> {
    let tls = config::initial_tls(cfg);
    match try_connect(cfg, database, tls).await {
        Err(e) if tls == Tls::On && cfg.ssl.mode.as_str() == "preferred" && is_tls_unsupported(&e) => {
            Ok((try_connect(cfg, database, Tls::Off).await.map_err(|e| my_error(&cfg.engine, e))?, Tls::Off))
        }
        other => other.map(|c| (c, tls)).map_err(|e| my_error(&cfg.engine, e)),
    }
}

async fn try_connect(cfg: &ConnectConfig, database: &str, tls: Tls) -> Result<Conn, mysql_async::Error> {
    let opts = config::opts(cfg, database, tls).map_err(|e| mysql_async::Error::Other(e.message.into()))?;
    with_timeout(cfg, Conn::new(opts)).await
}

async fn with_timeout<T>(cfg: &ConnectConfig, fut: impl std::future::Future<Output = Result<T, mysql_async::Error>>) -> Result<T, mysql_async::Error> {
    let secs = if cfg.connect_timeout_sec == 0 { DEFAULT_CONNECT_TIMEOUT_SEC } else { cfg.connect_timeout_sec };
    tokio::time::timeout(Duration::from_secs(secs), fut).await.unwrap_or_else(|_| {
        Err(mysql_async::Error::Io(std::io::Error::new(std::io::ErrorKind::TimedOut, tr!("driver.noResponseInS", secs = secs)).into()))
    })
}

#[async_trait]
impl DbDriver for MySqlDriver {
    fn default_port(&self) -> Option<u16> {
        Some(config::DEFAULT_PORT)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let (mut conn, _) = connect(cfg, &config::default_database(cfg)).await?;
        let version: Option<String> = conn.query_first("SELECT VERSION()").await.map_err(|e| my_error(&cfg.engine, e))?;
        let latency_ms = started.elapsed().as_millis() as u64;
        let _ = conn.disconnect().await;
        Ok(ServerInfo { version: server_name(&cfg.engine, &version.unwrap_or_default()), latency_ms })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        // Comprueba ya la conexión (y decide el TLS de `preferred`): si falla, se ve al pulsar «Conectar».
        let (conn, tls) = connect(&cfg, &config::default_database(&cfg)).await?;
        let _ = conn.disconnect().await;
        Ok(Arc::new(MySqlSession { flavor: Flavor::of(&cfg), cfg, tls, pools: Mutex::new(HashMap::new()) }))
    }
}

/// «8.4.3» → «MySQL 8.4.3»; «11.4.2-MariaDB-…» → «MariaDB 11.4.2»; TiDB trae su versión dentro.
fn server_name(engine: &str, version: &str) -> String {
    if let Some(i) = version.find("TiDB-") {
        return format!("TiDB {}", version[i + 5..].split('-').next().unwrap_or(""));
    }
    let number = version.split('-').next().unwrap_or(version);
    if version.contains("MariaDB") || engine == "mariadb" {
        format!("MariaDB {number}")
    } else {
        format!("MySQL {number}")
    }
}

pub struct MySqlSession {
    cfg: ConnectConfig,
    flavor: Flavor,
    tls: Tls,
    pools: Mutex<HashMap<String, Pool>>,
}

impl MySqlSession {
    fn engine(&self) -> &str {
        &self.cfg.engine
    }

    fn database<'a>(&'a self, database: &'a str) -> String {
        if database.is_empty() { config::default_database(&self.cfg) } else { database.to_string() }
    }

    fn opts(&self, database: &str) -> Result<Opts, AppError> {
        Ok(config::opts(&self.cfg, database, self.tls)?.into())
    }

    fn pool(&self, database: &str) -> Result<Pool, AppError> {
        let db = self.database(database);
        let mut pools = self.pools.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(pool) = pools.get(&db) {
            return Ok(pool.clone());
        }
        let pool = Pool::new(self.opts(&db)?);
        pools.insert(db, pool.clone());
        Ok(pool)
    }

    async fn conn(&self, database: &str) -> Result<Conn, AppError> {
        let pool = self.pool(database)?;
        with_timeout(&self.cfg, pool.get_conn()).await.map_err(|e| my_error(self.engine(), e))
    }

    fn query_timeout(&self) -> u64 {
        if self.cfg.query_timeout_sec == 0 { DEFAULT_QUERY_TIMEOUT_SEC } else { self.cfg.query_timeout_sec }
    }

    /// Lectura del visor de tabla, con el tiempo máximo de la conexión. Al cancelar, para en el servidor.
    async fn viewer<T: Send>(
        &self,
        database: &str,
        cancel: CancellationToken,
        read: impl for<'a> FnOnce(&'a mut Conn) -> BoxFuture<'a, Result<T, AppError>> + Send,
    ) -> Result<T, AppError> {
        let mut conn = self.conn(database).await?;
        let id = conn.id();
        run::set_timeout(&mut conn, self.flavor, self.query_timeout()).await;
        {
            let fut = read(&mut conn);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => return r,
                _ = cancel.cancelled() => {
                    self.kill_query(database, id).await;
                    let _ = tokio::time::timeout(CANCEL_GRACE, fut).await;
                }
            }
        }
        // No vuelve al pool: la orden de parar podría alcanzar a la siguiente consulta.
        let _ = tokio::time::timeout(CANCEL_GRACE, conn.disconnect()).await;
        Err(AppError::cancelled())
    }

    /// Para la consulta en curso de la conexión `id` desde otra conexión (no del pool, que puede estar lleno).
    async fn kill_query(&self, database: &str, id: u32) {
        if let Ok(opts) = self.opts(&self.database(database)) {
            let kill = async {
                if let Ok(mut killer) = Conn::new(opts).await {
                    let _ = killer.query_drop(format!("KILL QUERY {id}")).await;
                    let _ = killer.disconnect().await;
                }
            };
            let _ = tokio::time::timeout(CANCEL_GRACE, kill).await;
        }
    }
}

#[async_trait]
impl DbSession for MySqlSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        let mut c = self.conn("").await?;
        catalog::databases(&mut c, self.engine()).await
    }

    /// En MySQL cada base es su único esquema.
    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        let name = self.database(database);
        if name.is_empty() {
            return Err(AppError::new(t!("driver.chooseADatabase")).with_code("VALIDATION"));
        }
        Ok(vec![SchemaInfo { name }])
    }

    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        let mut c = self.conn(database).await?;
        catalog::tables(&mut c, self.engine(), schema).await
    }

    async fn list_columns(&self, database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        let mut c = self.conn(database).await?;
        catalog::columns(&mut c, self.engine(), schema, table).await
    }

    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        let mut c = self.conn(database).await?;
        catalog::functions(&mut c, self.engine(), schema).await
    }

    async fn table_details(&self, database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let mut c = self.conn(database).await?;
        let e = self.engine();
        Ok(TableDetails {
            summary: catalog::table(&mut c, e, schema, table).await?,
            columns: catalog::columns(&mut c, e, schema, table).await?,
            indexes: catalog::indexes(&mut c, e, schema, table).await?,
            relations_out: catalog::relations(&mut c, e, schema, table, true).await?,
            relations_in: catalog::relations(&mut c, e, schema, table, false).await?,
        })
    }

    async fn schema_details(&self, database: &str, schema: &str) -> Result<Option<Vec<TableDetails>>, AppError> {
        let mut c = self.conn(database).await?;
        bulk::schema_details(&mut c, self.engine(), schema).await.map(Some)
    }

    async fn table_ddl(&self, database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        let mut c = self.conn(database).await?;
        catalog::ddl(&mut c, self.engine(), schema, table).await
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let mut conn = self.conn(&req.database).await?;
        let id = conn.id();
        let ctx = run::Ctx { engine: self.engine(), flavor: self.flavor, default_timeout: self.query_timeout(), read_only: self.cfg.read_only };
        let outcome = {
            let fut = run::run_statements(&mut conn, req, &ctx);
            tokio::pin!(fut);
            tokio::select! {
                result = &mut fut => return result,
                _ = cancel.cancelled() => {
                    // Se para en el servidor y se espera a que la sentencia termine con «interrupted».
                    self.kill_query(&req.database, id).await;
                    // Si la red murió, no llegará nunca: se cierra la conexión y ya está.
                    tokio::time::timeout(CANCEL_GRACE, fut).await.unwrap_or_else(|_| Err(AppError::cancelled()))
                }
            }
        };
        // No vuelve al pool: si la consulta acababa de terminar, la orden de pararla alcanzaría a la siguiente.
        let _ = tokio::time::timeout(CANCEL_GRACE, conn.disconnect()).await;
        outcome
    }

    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        let mut conn = self.conn(database).await?;
        let id = conn.id();
        let ctx = run::Ctx { engine: self.engine(), flavor: self.flavor, default_timeout: 0, read_only: true };
        {
            let fut = lock::stream(&mut conn, &ctx, sql, &cancel, sink);
            tokio::pin!(fut);
            tokio::select! {
                result = &mut fut => return result,
                _ = cancel.cancelled() => {
                    self.kill_query(database, id).await;
                    let _ = tokio::time::timeout(CANCEL_GRACE, fut).await;
                }
            }
        }
        let _ = tokio::time::timeout(CANCEL_GRACE, conn.disconnect()).await;
        Err(AppError::cancelled())
    }

    async fn estimate(&self, database: &str, sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        let mut c = self.conn(database).await?;
        estimate::estimate(&mut c, self.engine(), sql).await
    }

    fn quote_ident(&self, name: &str) -> String {
        catalog::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        catalog::literal(value)
    }

    fn quote_text(&self, value: &str, data_type: &str) -> String {
        if data_type.eq_ignore_ascii_case("json") { self.quote_literal(&json_text(&value.into())) } else { self.quote_literal(value) }
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let (req, engine, flavor) = (req.clone(), self.engine().to_string(), self.flavor);
        self.viewer(&req.database.clone(), cancel, move |c| Box::pin(async move { table_data::table_data(c, &engine, flavor, &req).await })).await
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let (req, engine, flavor) = (req.clone(), self.engine().to_string(), self.flavor);
        self.viewer(&req.database.clone(), cancel, move |c| Box::pin(async move { table_data::table_count(c, &engine, flavor, &req, cap).await })).await
    }

    async fn connection_access(&self, database: &str) -> Result<ConnectionAccess, AppError> {
        let mut c = self.conn(database).await?;
        edit::connection_access(&mut c, self.engine(), self.cfg.read_only).await
    }

    async fn table_access(&self, database: &str, schema: &str, table: &str) -> Result<TableAccess, AppError> {
        let mut c = self.conn(database).await?;
        edit::table_access(&mut c, self.engine(), self.cfg.read_only, schema, table).await
    }

    async fn update_rows(&self, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        let mut c = self.conn(&req.database).await?;
        run::set_timeout(&mut c, self.flavor, self.query_timeout()).await;
        edit::update_rows(&mut c, self.engine(), self.cfg.read_only, req).await
    }

    async fn close(&self) {
        let pools: Vec<Pool> = self.pools.lock().unwrap_or_else(|e| e.into_inner()).drain().map(|(_, p)| p).collect();
        for pool in pools {
            let _ = pool.disconnect().await;
        }
    }
}
