//! Driver de SQLite (rusqlite, SQLite incluido en el binario). Un archivo = una base; los «esquemas» son
//! `main` y las bases adjuntas. Dos conexiones: una para el explorador y otra para las consultas, así una
//! consulta larga no bloquea el árbol. rusqlite es síncrono: todo va en `spawn_blocking`.

mod catalog;
mod edit;
mod errors;
mod run;
mod table_data;
mod values;

#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use rusqlite::{Connection, InterruptHandle, OpenFlags};
use tokio_util::sync::CancellationToken;

use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::infrastructure::drivers::gate::Gate;
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, ServerInfo};
use crate::modules::shared::i18n::t;
use errors::sqlite_error;

pub struct SqliteDriver;

/// `~/…` (o `~\…` en Windows) → carpeta del usuario (`HOME`; en Windows, `USERPROFILE`).
fn expand(path: &str) -> PathBuf {
    match path.strip_prefix("~/").or_else(|| path.strip_prefix("~\\")) {
        Some(rest) => std::env::var_os("HOME")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(PathBuf::from)
            .unwrap_or_default()
            .join(rest),
        None => PathBuf::from(path),
    }
}

fn check(cfg: &ConnectConfig) -> Result<PathBuf, AppError> {
    if cfg.auth_method == "sqlcipher" {
        return Err(AppError::new(t!("driver.databasesEncryptedWithSQLCipherArentAvailable")).with_code("UNSUPPORTED"));
    }
    if cfg.file_path.is_empty() {
        return Err(AppError::new(t!("driver.chooseTheDatabaseFile")).with_code("VALIDATION"));
    }
    let path = expand(&cfg.file_path);
    if !path.is_file() {
        return Err(AppError::new(t!("driver.theFileDoesntExist", path = path.display())).with_code("NOT_FOUND"));
    }
    Ok(path)
}

/// Abre sin crear el archivo. En solo lectura, además, `query_only` impide escribir aunque se intente.
fn open_connection(path: &PathBuf, read_only: bool) -> Result<Connection, AppError> {
    let flags = if read_only {
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX
    } else {
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX
    };
    let c = Connection::open_with_flags(path, flags).map_err(sqlite_error)?;
    c.busy_timeout(Duration::from_secs(5)).map_err(sqlite_error)?;
    c.execute_batch(if read_only { "PRAGMA foreign_keys = ON; PRAGMA query_only = ON;" } else { "PRAGMA foreign_keys = ON;" })
        .map_err(sqlite_error)?;
    // Comprueba que de verdad es una base SQLite (si no, falla aquí y no al explorar).
    c.query_row("SELECT count(*) FROM sqlite_master", [], |_| Ok(())).map_err(|e| {
        let mut err = sqlite_error(e);
        let message = err.message.clone();
        err = err.with_text(t!("driver.theFileIsntAValidSQLite", message = message));
        err
    })?;
    Ok(c)
}

#[async_trait]
impl DbDriver for SqliteDriver {
    fn default_port(&self) -> Option<u16> {
        None
    }

    async fn test(&self, cfg: &ConnectConfig) -> Result<ServerInfo, AppError> {
        let path = check(cfg)?;
        let read_only = cfg.read_only;
        tokio::task::spawn_blocking(move || {
            let started = Instant::now();
            let c = open_connection(&path, read_only)?;
            let version: String = c.query_row("SELECT sqlite_version()", [], |r| r.get(0)).map_err(sqlite_error)?;
            Ok(ServerInfo { version: format!("SQLite {version}"), latency_ms: started.elapsed().as_millis() as u64 })
        })
        .await
        .map_err(join_error)?
    }

    async fn open(&self, cfg: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError> {
        let path = check(&cfg)?;
        let read_only = cfg.read_only;
        let timeout = cfg.query_timeout_sec;
        tokio::task::spawn_blocking(move || {
            let meta = open_connection(&path, read_only)?;
            let query = open_connection(&path, read_only)?;
            let interrupt = query.get_interrupt_handle();
            let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "main".into());
            Ok(Arc::new(SqliteSession {
                name,
                meta: Arc::new(Mutex::new(Some(meta))),
                query: Arc::new(Mutex::new(Some(query))),
                interrupt: Arc::new(interrupt),
                timeout,
                read_only,
            }) as Arc<dyn DbSession>)
        })
        .await
        .map_err(join_error)?
    }
}

fn join_error(e: tokio::task::JoinError) -> AppError {
    AppError::new(t!("driver.internalErrorWhileUsingSQLite", e = e))
}

/// La conexión, si la sesión sigue abierta.
fn open_conn(slot: &Option<Connection>) -> Result<&Connection, AppError> {
    slot.as_ref().ok_or_else(|| AppError::new(t!("driver.theConnectionToTheSQLiteDatabase")).with_code("CLOSED"))
}

pub struct SqliteSession {
    name: String,
    /// `None` tras `close`: así se suelta el archivo (en Windows, abierto no se puede borrar ni mover).
    meta: Arc<Mutex<Option<Connection>>>,
    query: Arc<Mutex<Option<Connection>>>,
    interrupt: Arc<InterruptHandle>,
    timeout: u64,
    read_only: bool,
}

impl SqliteSession {
    /// Ejecuta `f` con la conexión del explorador en un hilo aparte.
    async fn with_meta<T: Send + 'static>(&self, f: impl FnOnce(&Connection) -> Result<T, AppError> + Send + 'static) -> Result<T, AppError> {
        let conn = self.meta.clone();
        tokio::task::spawn_blocking(move || f(open_conn(&conn.lock().unwrap_or_else(|e| e.into_inner()))?)).await.map_err(join_error)?
    }

    /// Ejecuta `f` con la conexión de consultas; se interrumpe al cancelar o al pasar el tiempo máximo.
    async fn with_query<T: Send + 'static>(
        &self,
        timeout_sec: u64,
        cancel: CancellationToken,
        f: impl FnOnce(&Connection) -> Result<T, AppError> + Send + 'static,
    ) -> Result<T, AppError> {
        let conn = self.query.clone();
        let gate = Arc::new(Gate::default());
        let turn = gate.clone();
        let job = tokio::task::spawn_blocking(move || {
            let guard = conn.lock().unwrap_or_else(|e| e.into_inner());
            if !turn.enter() {
                return Err(AppError::cancelled());
            }
            let result = open_conn(&guard).and_then(f);
            turn.leave();
            result
        });
        tokio::pin!(job);
        let limit = async {
            if timeout_sec == 0 {
                std::future::pending::<()>().await
            } else {
                tokio::time::sleep(Duration::from_secs(timeout_sec)).await
            }
        };
        let timed_out = tokio::select! {
            r = &mut job => return r.map_err(join_error)?,
            _ = cancel.cancelled() => false,
            _ = limit => true,
        };
        let expired = || AppError::new(t!("driver.theQueryExceededTheTimeLimit", timeout_sec = timeout_sec)).with_code("TIMEOUT");
        if gate.stop(|| self.interrupt.interrupt()) {
            return Err(if timed_out { expired() } else { AppError::cancelled() });
        }
        match gate.finish(job, || self.interrupt.interrupt()).await.map_err(join_error)? {
            Err(e) if timed_out && e.code.as_deref() == Some(errors::CANCELLED) => {
                Err(expired())
            }
            other => other,
        }
    }
}

fn owned(a: &str, b: &str) -> (String, String) {
    (a.to_string(), b.to_string())
}

#[async_trait]
impl DbSession for SqliteSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        Ok(vec![DatabaseInfo { name: self.name.clone() }])
    }

    async fn list_schemas(&self, _database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        self.with_meta(catalog::schemas).await
    }

    async fn list_tables(&self, _database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        let schema = schema.to_string();
        self.with_meta(move |c| catalog::tables(c, &schema, None)).await
    }

    async fn list_columns(&self, _database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        let (schema, table) = owned(schema, table);
        self.with_meta(move |c| catalog::columns(c, &schema, &table)).await
    }

    /// SQLite no tiene funciones guardadas en la base.
    async fn list_functions(&self, _database: &str, _schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        Ok(Vec::new())
    }

    async fn table_details(&self, _database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let (schema, table) = owned(schema, table);
        self.with_meta(move |c| {
            Ok(TableDetails {
                summary: catalog::table(c, &schema, &table)?,
                columns: catalog::columns(c, &schema, &table)?,
                indexes: catalog::indexes(c, &schema, &table)?,
                relations_out: catalog::relations_out(c, &schema, &table)?,
                relations_in: catalog::relations_in(c, &schema, &table)?,
            })
        })
        .await
    }

    async fn table_ddl(&self, _database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        let (schema, table) = owned(schema, table);
        self.with_meta(move |c| catalog::ddl(c, &schema, &table)).await
    }

    async fn stream(&self, _database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        // rusqlite es síncrono: lee en su hilo y manda los lotes por un canal; aquí se escriben en el destino.
        let (tx, mut rx) = tokio::sync::mpsc::channel(4);
        let sql = sql.to_string();
        let cells = sink.cells();
        let reading = self.with_query(0, cancel, move |c| run::stream(c, &sql, &tx, cells));
        tokio::pin!(reading);
        let mut failed = None;
        loop {
            tokio::select! {
                msg = rx.recv(), if failed.is_none() => match msg {
                    Some(run::Streamed::Columns(cols)) => failed = sink.columns(&cols).err(),
                    Some(run::Streamed::Rows(rows)) => failed = sink.rows(rows).err(),
                    // El hilo terminó: queda su resultado.
                    None => return reading.await,
                },
                result = &mut reading => {
                    // Lo que quedó en el canal todavía se escribe.
                    while let (None, Ok(msg)) = (&failed, rx.try_recv()) {
                        failed = match msg {
                            run::Streamed::Columns(cols) => sink.columns(&cols).err(),
                            run::Streamed::Rows(rows) => sink.rows(rows).err(),
                        };
                    }
                    return match failed {
                        Some(e) => Err(e),
                        None => result,
                    };
                }
            }
            if failed.is_some() {
                // Al soltar el receptor, el hilo de lectura para en el siguiente lote.
                rx.close();
            }
        }
    }

    /// SQLite no estima filas en su plan, y la base es local: no hace falta avisar.
    async fn estimate(&self, _database: &str, _sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        Ok(None)
    }

    fn quote_ident(&self, name: &str) -> String {
        values::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        values::literal(value)
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let req = req.clone();
        let timeout = req.timeout_sec.unwrap_or(self.timeout);
        self.with_query(timeout, cancel, move |c| run::run_statements(c, &req)).await
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let req = req.clone();
        self.with_query(self.timeout, cancel, move |c| table_data::table_data(c, &req)).await
    }

    async fn table_count(&self, req: &TableDataRequest, _cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let req = req.clone();
        self.with_query(self.timeout, cancel, move |c| table_data::table_count(c, &req)).await
    }

    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        let read_only = self.read_only;
        self.with_meta(move |c| edit::connection_access(c, read_only, "main")).await
    }

    async fn table_access(&self, _database: &str, schema: &str, table: &str) -> Result<TableAccess, AppError> {
        let (schema, table) = owned(schema, table);
        let read_only = self.read_only;
        self.with_meta(move |c| edit::table_access(c, read_only, &schema, &table)).await
    }

    /// En la conexión de consultas (la del visor de tablas), con su tiempo máximo.
    async fn update_rows(&self, req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        let req = req.clone();
        let read_only = self.read_only;
        self.with_query(self.timeout, CancellationToken::new(), move |c| edit::update_rows(c, read_only, &req)).await
    }

    /// Suelta las dos conexiones (y con ellas el archivo). Si hay una consulta en curso, primero se interrumpe.
    async fn close(&self) {
        self.interrupt.interrupt();
        let (meta, query) = (self.meta.clone(), self.query.clone());
        let _ = tokio::task::spawn_blocking(move || {
            meta.lock().unwrap_or_else(|e| e.into_inner()).take();
            query.lock().unwrap_or_else(|e| e.into_inner()).take();
        })
        .await;
    }
}
