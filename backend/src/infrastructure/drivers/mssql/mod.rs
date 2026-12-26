//! Driver de SQL Server (tiberius, TDS). Sirve también a Azure SQL con usuario y contraseña.
//! Un pool propio por base de datos dentro de la sesión (como MySQL): así cada conexión ya tiene su base.
//!
//! Cancelar o pasar el tiempo máximo deja la conexión a medias: se cierra (el servidor, al ver el cierre,
//! para la consulta y deshace su transacción) en vez de volver al pool.

mod catalog;
mod config;
mod ddl;
mod edit;
mod errors;
mod guard;
mod lexer;
mod messages;
mod run;
mod script;
mod stream;
mod table_data;
mod values;

#[cfg(test)]
mod tests;
#[cfg(test)]
mod lock_tests;

use std::collections::HashMap;
use std::ops::{Deref, DerefMut};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use futures_util::TryStreamExt;
use serde_json::Value;
use tiberius::{QueryItem, SqlBrowser, ToSql};
use tokio::net::TcpStream;
use tokio_util::compat::{Compat, TokioAsyncWriteCompatExt};
use tokio_util::sync::CancellationToken;

use crate::infrastructure::drivers::liveness::Pulse;
use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::transactions;
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, ServerInfo};
use crate::modules::shared::i18n::t;
use errors::{is_connection_error, ms_error};
use values::{columns_meta, row_values};

pub type Client = tiberius::Client<stream::Coalesced<Compat<TcpStream>>>;

const DEFAULT_CONNECT_TIMEOUT_SEC: u64 = 15;
/// Conexiones libres por base (explorador + consultas en paralelo).
const POOL_SIZE: usize = 4;
/// Una conexión libre más tiempo que esto se cierra: el servidor o un firewall pueden haberla cortado.
const MAX_IDLE: Duration = Duration::from_secs(300);

pub struct MssqlDriver;

async fn connect(cfg: &ConnectConfig, database: &str) -> Result<Client, AppError> {
    let secs = if cfg.connect_timeout_sec == 0 { DEFAULT_CONNECT_TIMEOUT_SEC } else { cfg.connect_timeout_sec };
    tokio::time::timeout(Duration::from_secs(secs), dial(cfg, database))
        .await
        .unwrap_or_else(|_| Err(AppError::new(t!("driver.couldntConnectToTheServerNo", secs = secs)).with_code("CONNECTION")))
}

async fn dial(cfg: &ConnectConfig, database: &str) -> Result<Client, AppError> {
    let config = config::config(cfg, database)?;
    let tcp = if let Some(name) = config::instance(cfg) {
        // Instancia con nombre: SQL Browser dice el puerto.
        TcpStream::connect_named(&config).await.map_err(|e| match e {
            // No contestó o no la conoce.
            tiberius::error::Error::Conversion(_) => AppError::new(t!("driver.theInstanceWasntFound", name = name, host = cfg.host)).with_code("CONNECTION"),
            other => ms_error(&cfg.engine, other),
        })?
    } else {
        TcpStream::connect(config.get_addr()).await.map_err(|e| AppError::new(t!("driver.couldntConnectToTheServer2", e = e)).with_code("CONNECTION"))?
    };
    let _ = tcp.set_nodelay(true);
    match tiberius::Client::connect(config, stream::Coalesced::new(tcp.compat_write())).await {
        // Azure SQL redirige a otro nodo tras el inicio de sesión.
        Err(tiberius::error::Error::Routing { host, port }) => {
            let mut config = config::config(cfg, database)?;
            config.host(&host);
            config.port(port);
            let tcp = TcpStream::connect((host.as_str(), port))
                .await
                .map_err(|e| AppError::new(t!("driver.couldntConnectTo2", host = host, port = port, e = e)).with_code("CONNECTION"))?;
            let _ = tcp.set_nodelay(true);
            tiberius::Client::connect(config, stream::Coalesced::new(tcp.compat_write())).await.map_err(|e| ms_error(&cfg.engine, e))
        }
        other => other.map_err(|e| ms_error(&cfg.engine, e)),
    }
}

#[async_trait]
impl DbDriver for MssqlDriver {
    fn default_port(&self) -> Option<u16> {
        Some(config::DEFAULT_PORT)
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let started = Instant::now();
        let mut c = connect(cfg, &config::default_database(cfg)).await?;
        let version = server_version(&mut c, &cfg.engine).await?;
        let latency_ms = started.elapsed().as_millis() as u64;
        let _ = c.close().await;
        Ok(ServerInfo { version, latency_ms })
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        // Comprueba ya la conexión: si falla, se ve al pulsar «Conectar». La conexión se queda en el pool.
        let database = config::default_database(&cfg);
        let client = connect(&cfg, &database).await?;
        let session = MssqlSession { cfg, pools: Mutex::new(HashMap::new()), pulse: Pulse::default() };
        session.give_back(&database, client);
        Ok(Arc::new(session))
    }
}

/// «SQL Server 2022 (16.0.4135.4)» o «Azure SQL Database (12.0.2000.8)».
async fn server_version(c: &mut Client, engine: &str) -> Result<String, AppError> {
    let r = rows(
        c,
        engine,
        "SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(128)), CAST(SERVERPROPERTY('EngineEdition') AS int)",
        &[],
    )
    .await?;
    let (version, edition) = r.first().map(|r| (text(&r[0]), num(&r[1]))).unwrap_or_default();
    Ok(product_name(&version, edition))
}

fn product_name(version: &str, edition: i64) -> String {
    if edition == 5 {
        return format!("Azure SQL Database ({version})");
    }
    if edition == 8 {
        return format!("Azure SQL Managed Instance ({version})");
    }
    let year = match version.split('.').next().and_then(|m| m.parse::<u32>().ok()) {
        Some(17) => "2025",
        Some(16) => "2022",
        Some(15) => "2019",
        Some(14) => "2017",
        Some(13) => "2016",
        Some(12) => "2014",
        Some(11) => "2012",
        _ => return format!("SQL Server {version}"),
    };
    format!("SQL Server {year} ({version})")
}

struct Idle {
    client: Client,
    since: Instant,
}

pub struct MssqlSession {
    cfg: ConnectConfig,
    pools: Mutex<HashMap<String, Vec<Idle>>>,
    pulse: Pulse,
}

/// Conexión prestada del pool: vuelve a él al soltarla, salvo que se descarte.
struct Lease<'a> {
    session: &'a MssqlSession,
    database: String,
    client: Option<Client>,
}

impl Lease<'_> {
    /// Cierra la conexión en vez de devolverla (quedó a medias o se perdió).
    fn discard(&mut self) {
        self.client = None;
    }

    /// Devuelve el resultado; si fue un error de conexión, la conexión no vuelve al pool.
    fn settle<T>(&mut self, r: Result<T, AppError>) -> Result<T, AppError> {
        if r.as_ref().is_err_and(is_connection_error) {
            self.discard();
        }
        r
    }
}

impl Deref for Lease<'_> {
    type Target = Client;
    fn deref(&self) -> &Client {
        self.client.as_ref().expect("conexión prestada")
    }
}

impl DerefMut for Lease<'_> {
    fn deref_mut(&mut self) -> &mut Client {
        self.client.as_mut().expect("conexión prestada")
    }
}

impl Drop for Lease<'_> {
    fn drop(&mut self) {
        if let Some(client) = self.client.take() {
            self.session.give_back(&self.database, client);
        }
    }
}

impl MssqlSession {
    fn engine(&self) -> &str {
        &self.cfg.engine
    }

    fn database(&self, database: &str) -> String {
        if database.is_empty() { config::default_database(&self.cfg) } else { database.to_string() }
    }

    fn give_back(&self, database: &str, client: Client) {
        let mut pools = self.pools.lock().unwrap_or_else(|e| e.into_inner());
        let idle = pools.entry(database.to_string()).or_default();
        if idle.len() < POOL_SIZE {
            idle.push(Idle { client, since: Instant::now() });
        }
    }

    fn take_idle(&self, database: &str) -> Option<Idle> {
        let mut pools = self.pools.lock().unwrap_or_else(|e| e.into_inner());
        let idle = pools.get_mut(database)?;
        idle.retain(|i| i.since.elapsed() < MAX_IDLE);
        idle.pop()
    }

    async fn conn(&self, database: &str) -> Result<Lease<'_>, AppError> {
        let database = self.database(database);
        while let Some(Idle { mut client, since }) = self.take_idle(&database) {
            let ping = async { client.simple_query("SELECT 1").await?.into_results().await };
            if self.pulse.usable(since.elapsed(), ping).await {
                return Ok(Lease { session: self, database, client: Some(client) });
            }
        }
        let client = connect(&self.cfg, &database).await?;
        Ok(Lease { session: self, database, client: Some(client) })
    }

    fn query_timeout(&self, requested: Option<u64>) -> Option<Duration> {
        let secs = requested.unwrap_or(self.cfg.query_timeout_sec);
        (secs > 0).then(|| Duration::from_secs(secs))
    }
}

/// Filas de una consulta con parámetros (`@P1`…), ya como JSON.
async fn rows(c: &mut Client, engine: &str, sql: &str, params: &[&str]) -> Result<Vec<Vec<Value>>, AppError> {
    Ok(query_meta(c, engine, sql, params).await?.1)
}

/// Columnas y filas del primer resultado de una consulta con parámetros.
async fn query_meta(c: &mut Client, engine: &str, sql: &str, params: &[&str]) -> Result<(Vec<ColumnMeta>, Vec<Vec<Value>>), AppError> {
    let fail = |e| ms_error(engine, e);
    let p: Vec<&dyn ToSql> = params.iter().map(|s| s as &dyn ToSql).collect();
    let mut stream = c.query(sql, &p).await.map_err(fail)?;
    let meta = stream.columns().await.map_err(fail)?.map(columns_meta).unwrap_or_default();
    let (mut cells, mut data) = (Cells::shown(), Vec::new());
    while let Some(item) = stream.try_next().await.map_err(fail)? {
        match item {
            QueryItem::Row(row) if row.result_index() == 0 => data.push(row_values(&row, &mut cells)),
            _ => {}
        }
    }
    Ok((meta, data))
}

fn text(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn opt_text(v: &Value) -> Option<String> {
    Some(text(v)).filter(|s| !v.is_null() && !s.is_empty())
}

fn num(v: &Value) -> i64 {
    match v {
        Value::Number(n) => n.as_i64().unwrap_or(0),
        Value::String(s) => s.parse().unwrap_or(0),
        Value::Bool(b) => *b as i64,
        _ => 0,
    }
}

fn flag(v: &Value) -> bool {
    num(v) != 0
}

#[async_trait]
impl DbSession for MssqlSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        let mut c = self.conn("").await?;
        let r = catalog::databases(&mut c, self.engine()).await;
        c.settle(r)
    }

    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        let mut c = self.conn(database).await?;
        let r = catalog::schemas(&mut c, self.engine()).await;
        c.settle(r)
    }

    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        let mut c = self.conn(database).await?;
        let r = catalog::tables(&mut c, self.engine(), schema).await;
        c.settle(r)
    }

    async fn list_columns(&self, database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        let mut c = self.conn(database).await?;
        let r = catalog::columns(&mut c, self.engine(), schema, table).await;
        c.settle(r)
    }

    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        let mut c = self.conn(database).await?;
        let r = catalog::functions(&mut c, self.engine(), schema).await;
        c.settle(r)
    }

    async fn table_details(&self, database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let mut c = self.conn(database).await?;
        let e = self.engine();
        let r = async {
            Ok(TableDetails {
                summary: catalog::table(&mut c, e, schema, table).await?,
                columns: catalog::columns(&mut c, e, schema, table).await?,
                indexes: catalog::indexes(&mut c, e, schema, table).await?,
                relations_out: catalog::relations(&mut c, e, schema, table, true).await?,
                relations_in: catalog::relations(&mut c, e, schema, table, false).await?,
            })
        }
        .await;
        c.settle(r)
    }

    async fn table_ddl(&self, database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        let mut c = self.conn(database).await?;
        let r = ddl::ddl(&mut c, self.engine(), schema, table).await;
        c.settle(r)
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let plan = script::explained(&req.sql)?;
        let mut c = self.conn(&req.database).await?;
        let database = self.database(&req.database);
        let ctx = run::Ctx { engine: self.engine(), read_only: self.cfg.read_only, cfg: &self.cfg, database: &database };
        let limit = self.query_timeout(req.timeout_sec);
        let outcome = {
            let fut = async {
                match &plan {
                    Some(batch) => run::explain(&mut c, req, &ctx, batch).await,
                    None => run::run_script(&mut c, req, &ctx).await,
                }
            };
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => Some(r),
                _ = cancel.cancelled() => None,
                _ = sleep_or_forever(limit) => Some(Err(timeout_error(limit))),
            }
        };
        let Some(mut outcome) = outcome else {
            // Cerrar la conexión para la consulta en el servidor y deshace lo que estuviera a medias.
            c.discard();
            return Err(AppError::cancelled());
        };
        if plan.is_some() || outcome.as_ref().is_err_and(|e| e.code.as_deref() == Some("TIMEOUT") || is_connection_error(e)) {
            c.discard();
            return outcome;
        }
        // Una transacción abierta no puede volver al pool: se cierra la conexión (y se deshace).
        if open_transaction(&mut c, self.engine()).await {
            c.discard();
            outcome = transactions::rolled_back(outcome, self.engine(), &req.sql);
        }
        c.settle(outcome)
    }

    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        let mut c = self.conn(database).await?;
        let outcome = {
            let fut = run::stream(&mut c, self.engine(), sql, &cancel, sink);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => r,
                _ = cancel.cancelled() => Err(AppError::cancelled()),
            }
        };
        if outcome.is_err() {
            // Puede haber quedado a medias o dentro de la transacción de la exportación.
            c.discard();
        }
        outcome
    }

    async fn estimate(&self, _database: &str, _sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        // El plan estimado (SHOWPLAN_XML) no da un número de filas fiable para avisar antes de ejecutar.
        Ok(None)
    }

    fn quote_ident(&self, name: &str) -> String {
        catalog::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        catalog::literal(value)
    }

    fn quote_binary(&self, hex: &str) -> String {
        format!("0x{hex}")
    }

    /// `bit` no tiene TRUE ni FALSE.
    fn quote_bool(&self, value: bool) -> &'static str {
        if value { "1" } else { "0" }
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let mut c = self.conn(&req.database).await?;
        let limit = self.query_timeout(None);
        let r = {
            let fut = table_data::table_data(&mut c, self.engine(), req);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => r,
                _ = cancel.cancelled() => Err(AppError::cancelled()),
                _ = sleep_or_forever(limit) => Err(timeout_error(limit)),
            }
        };
        // Con un filtro libre puede haber quedado dentro de la transacción: tampoco vuelve al pool. Cerrarla la para en el servidor.
        if r.as_ref().is_err_and(|e| req.raw_where.is_some() || matches!(e.code.as_deref(), Some("TIMEOUT" | "CANCELLED"))) {
            c.discard();
        }
        c.settle(r)
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let mut c = self.conn(&req.database).await?;
        let limit = self.query_timeout(None);
        let r = {
            let fut = table_data::table_count(&mut c, self.engine(), req, cap);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => r,
                _ = cancel.cancelled() => Err(AppError::cancelled()),
                _ = sleep_or_forever(limit) => Err(timeout_error(limit)),
            }
        };
        // Con un filtro libre puede haber quedado dentro de la transacción: tampoco vuelve al pool. Cerrarla la para en el servidor.
        if r.as_ref().is_err_and(|e| req.raw_where.is_some() || matches!(e.code.as_deref(), Some("TIMEOUT" | "CANCELLED"))) {
            c.discard();
        }
        c.settle(r)
    }

    async fn connection_access(&self, database: &str) -> Result<ConnectionAccess, AppError> {
        let mut c = self.conn(database).await?;
        let r = edit::connection_access(&mut c, self.engine(), self.cfg.read_only).await;
        c.settle(r)
    }

    async fn table_access(&self, database: &str, schema: &str, table: &str) -> Result<TableAccess, AppError> {
        let mut c = self.conn(database).await?;
        let r = edit::table_access(&mut c, self.engine(), self.cfg.read_only, schema, table).await;
        c.settle(r)
    }

    async fn update_rows(&self, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        let mut c = self.conn(&req.database).await?;
        let limit = self.query_timeout(None);
        let r = {
            let fut = edit::update_rows(&mut c, self.engine(), self.cfg.read_only, req);
            tokio::pin!(fut);
            tokio::select! {
                r = &mut fut => r,
                _ = sleep_or_forever(limit) => Err(AppError::new(t!("driver.savingTookLongerThanTheTime")).with_code("TIMEOUT")),
            }
        };
        if r.is_err() {
            // Tras un error dentro de la transacción la conexión no se reutiliza (se deshace al cerrarla).
            c.discard();
        }
        r
    }

    async fn close(&self) {
        let all: Vec<Idle> = self.pools.lock().unwrap_or_else(|e| e.into_inner()).drain().flat_map(|(_, v)| v).collect();
        for idle in all {
            let _ = idle.client.close().await;
        }
    }
}

fn timeout_error(limit: Option<Duration>) -> AppError {
    let secs = limit.map(|l| l.as_secs()).unwrap_or(0);
    AppError::new(t!("driver.theQueryExceededTheTimeLimit2", secs = secs)).with_code("TIMEOUT")
}

async fn sleep_or_forever(limit: Option<Duration>) {
    match limit {
        Some(l) => tokio::time::sleep(l).await,
        None => std::future::pending().await,
    }
}

/// ¿Quedó una transacción abierta en la conexión? Si no se puede saber, se supone que sí.
async fn open_transaction(c: &mut Client, engine: &str) -> bool {
    match rows(c, engine, "SELECT @@TRANCOUNT", &[]).await {
        Ok(r) => r.first().map(|r| num(&r[0]) > 0).unwrap_or(false),
        Err(_) => true,
    }
}

#[cfg(test)]
mod name_tests {
    use super::product_name;

    #[test]
    fn nombra_la_version() {
        assert_eq!(product_name("16.0.4135.4", 3), "SQL Server 2022 (16.0.4135.4)");
        assert_eq!(product_name("12.0.2000.8", 5), "Azure SQL Database (12.0.2000.8)");
        assert_eq!(product_name("99.0", 2), "SQL Server 99.0");
    }
}
