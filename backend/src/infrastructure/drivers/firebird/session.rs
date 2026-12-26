//! Sesión abierta de Firebird: conexión del explorador y conexión de consultas. El crate es síncrono: todo va en
//! `spawn_blocking` (ver `jobs`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Instant;

use async_trait::async_trait;
use rsfbclient::prelude::*;
use rsfbclient::SimpleConnection;
use tokio_util::sync::CancellationToken;

use super::{Target, catalog, join_error, jobs, routines, run, table_data, values};
use crate::infrastructure::drivers::liveness::{Health, Pulse, CANCEL_GRACE, CHECK_TIMEOUT};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbSession, RowSink};

/// Una conexión y su sustituta: si deja de contestar, su hilo se queda esperando con ella y se abre otra.
pub struct Slot {
    link: Mutex<SharedLink>,
    target: Target,
    pulse: Pulse,
    closed: AtomicBool,
}

pub type SharedLink = Arc<Mutex<Link>>;

/// Una conexión que se vuelve a abrir sola si el servidor la cortó (un reinicio, la red…).
pub struct Link {
    conn: Option<SimpleConnection>,
    target: Target,
    used: Instant,
}

impl Link {
    fn new(conn: Option<SimpleConnection>, target: Target) -> SharedLink {
        Arc::new(Mutex::new(Self { conn, target, used: Instant::now() }))
    }

    /// La conexión; si se perdió, una nueva.
    pub fn live(&mut self) -> Result<&mut SimpleConnection, AppError> {
        self.used = Instant::now();
        match self.conn {
            Some(ref mut c) => Ok(c),
            None => Ok(self.conn.insert(self.target.connect()?)),
        }
    }

    /// Tras un error de conexión: la próxima vez se abre otra.
    pub fn lost(&mut self) {
        self.conn = None;
    }

    /// Le pregunta algo al servidor; si no contesta bien, la da por perdida.
    fn check(&mut self) {
        if self.conn.as_mut().is_some_and(|c| c.query_first::<(), (i32,)>("SELECT 1 FROM rdb$database", ()).is_err()) {
            self.conn = None;
        }
    }

    pub fn done(&mut self) {
        self.used = Instant::now();
    }
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Slot {
    pub fn new(conn: SimpleConnection, target: Target) -> Arc<Self> {
        Arc::new(Self { link: Mutex::new(Link::new(Some(conn), target.clone())), target, pulse: Pulse::default(), closed: AtomicBool::new(false) })
    }

    /// La conexión que toca usar, comprobada si llevaba un rato parada. `None` si la sesión ya se cerró.
    pub async fn ready(&self) -> Option<SharedLink> {
        if self.closed.load(Ordering::SeqCst) {
            return None;
        }
        let link = lock(&self.link).clone();
        // Ocupada con otra consulta: está viva y se espera el turno.
        let idle = link.try_lock().ok().map(|l| l.used.elapsed());
        let answered = match idle.map(|idle| self.pulse.health(idle)) {
            None | Some(Health::Fresh) => true,
            Some(Health::Dead) => false,
            Some(Health::Check) => {
                let link = link.clone();
                let check = tokio::task::spawn_blocking(move || lock(&link).check());
                tokio::time::timeout(CHECK_TIMEOUT, check).await.is_ok()
            }
        };
        if answered { Some(link) } else { Some(self.abandon()) }
    }

    /// La conexión no contesta: su hilo no se puede parar, así que se deja atrás y se empieza con otra.
    pub fn abandon(&self) -> SharedLink {
        self.pulse.silent();
        let fresh = Link::new(None, self.target.clone());
        *lock(&self.link) = fresh.clone();
        fresh
    }

    async fn close(&self) {
        self.closed.store(true, Ordering::SeqCst);
        let link = lock(&self.link).clone();
        let closing = tokio::task::spawn_blocking(move || {
            if let Some(c) = lock(&link).conn.take() {
                let _ = c.close();
            }
        });
        let _ = tokio::time::timeout(CANCEL_GRACE, closing).await;
    }
}

pub struct FirebirdSession {
    /// Nombre de la base (también hace de único esquema).
    pub name: String,
    pub meta: Arc<Slot>,
    pub query: Arc<Slot>,
    pub timeout: u64,
    pub read_only: bool,
}

impl FirebirdSession {
    async fn with_meta<T: Send + 'static>(&self, f: impl FnOnce(&mut run::Conn) -> Result<T, AppError> + Send + 'static) -> Result<T, AppError> {
        let link = self.meta.ready().await.ok_or_else(jobs::closed)?;
        tokio::task::spawn_blocking(move || jobs::use_conn(&link, |_| Ok(()), f)).await.map_err(join_error)?
    }

    async fn with_query<T: Send + 'static>(
        &self,
        timeout_sec: u64,
        cancel: CancellationToken,
        f: impl FnOnce(&mut run::Conn) -> Result<T, AppError> + Send + 'static,
    ) -> Result<T, AppError> {
        jobs::cancellable(self.query.clone(), timeout_sec, cancel, f).await
    }
}

#[async_trait]
impl DbSession for FirebirdSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        Ok(vec![DatabaseInfo { name: self.name.clone() }])
    }

    async fn list_schemas(&self, _database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        Ok(vec![SchemaInfo { name: self.name.clone() }])
    }

    async fn list_tables(&self, _database: &str, _schema: &str) -> Result<Vec<TableSummary>, AppError> {
        let schema = self.name.clone();
        self.with_meta(move |c| catalog::tables(c, &schema, None)).await
    }

    async fn list_columns(&self, _database: &str, _schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        let (schema, table) = (self.name.clone(), table.to_string());
        self.with_meta(move |c| catalog::columns(c, &schema, &table)).await
    }

    async fn list_functions(&self, _database: &str, _schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        let schema = self.name.clone();
        self.with_meta(move |c| routines::functions(c, &schema)).await
    }

    async fn table_details(&self, _database: &str, _schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let (schema, table) = (self.name.clone(), table.to_string());
        self.with_meta(move |c| {
            Ok(TableDetails {
                summary: catalog::table(c, &schema, &table)?,
                columns: catalog::columns(c, &schema, &table)?,
                indexes: catalog::indexes(c, &table)?,
                relations_out: catalog::relations(c, &schema, &table, false)?,
                relations_in: catalog::relations(c, &schema, &table, true)?,
            })
        })
        .await
    }

    async fn table_ddl(&self, _database: &str, _schema: &str, table: &str) -> Result<String, AppError> {
        let (schema, table) = (self.name.clone(), table.to_string());
        self.with_meta(move |c| routines::ddl(c, &schema, &table)).await
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let (req, read_only) = (req.clone(), self.read_only);
        let timeout = req.timeout_sec.unwrap_or(self.timeout);
        self.with_query(timeout, cancel, move |c| run::run_statements(c, &req, read_only)).await
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let mut req = req.clone();
        req.schema = self.name.clone();
        self.with_query(self.timeout, cancel, move |c| table_data::table_data(c, &req)).await
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let mut req = req.clone();
        req.schema = self.name.clone();
        self.with_query(self.timeout, cancel, move |c| table_data::table_count(c, &req, cap)).await
    }

    async fn stream(&self, _database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        // El crate es síncrono: lee en su hilo y manda los lotes por un canal; aquí se escriben en el destino.
        let (tx, mut rx) = tokio::sync::mpsc::channel(4);
        let sql = sql.to_string();
        let cells = sink.cells();
        let reading = self.with_query(0, cancel, move |c| run::stream(c, &sql, &tx, cells));
        tokio::pin!(reading);
        let mut failed = None;
        let write = |sink: &mut dyn RowSink, msg| match msg {
            run::Streamed::Columns(cols) => sink.columns(&cols).err(),
            run::Streamed::Rows(rows) => sink.rows(rows).err(),
        };
        loop {
            tokio::select! {
                msg = rx.recv(), if failed.is_none() => match msg {
                    Some(m) => failed = write(sink, m),
                    None => return reading.await,
                },
                result = &mut reading => {
                    while let (None, Ok(m)) = (&failed, rx.try_recv()) {
                        failed = write(sink, m);
                    }
                    return match failed { Some(e) => Err(e), None => result };
                }
            }
            if failed.is_some() {
                // Al soltar el receptor, el hilo de lectura para en el siguiente lote.
                rx.close();
            }
        }
    }

    async fn estimate(&self, _database: &str, _sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        Ok(None)
    }

    fn quote_ident(&self, name: &str) -> String {
        values::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        values::literal(value)
    }

    /// La edición de filas aún no está hecha para Firebird.
    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        let reason = if self.read_only { AccessReason::ReadOnlySetting } else { AccessReason::Unsupported };
        Ok(ConnectionAccess::blocked(reason, None))
    }

    async fn close(&self) {
        self.meta.close().await;
        self.query.close().await;
    }
}
