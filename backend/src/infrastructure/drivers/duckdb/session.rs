//! Sesión abierta de DuckDB: conexión del explorador y conexión de consultas (interrumpible).

use std::sync::{Arc, Mutex};
use std::time::Duration;

use ::duckdb::{Connection, InterruptHandle};
use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use super::{catalog, errors, join_error, run, table_data, values};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::infrastructure::drivers::gate::Gate;
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbSession, RowSink};
use crate::modules::shared::i18n::t;

pub struct DuckDbSession {
    pub name: String,
    pub meta: Arc<Mutex<Connection>>,
    pub query: Arc<Mutex<Connection>>,
    pub interrupt: Arc<InterruptHandle>,
    pub timeout: u64,
    pub read_only: bool,
}

impl DuckDbSession {
    /// Ejecuta `f` con la conexión del explorador en un hilo aparte.
    async fn with_meta<T: Send + 'static>(&self, f: impl FnOnce(&Connection) -> Result<T, AppError> + Send + 'static) -> Result<T, AppError> {
        let conn = self.meta.clone();
        tokio::task::spawn_blocking(move || f(&conn.lock().unwrap_or_else(|e| e.into_inner()))).await.map_err(join_error)?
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
            let result = f(&guard);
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
impl DbSession for DuckDbSession {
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

    async fn list_functions(&self, _database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        let schema = schema.to_string();
        self.with_meta(move |c| catalog::functions(c, &schema)).await
    }

    async fn table_details(&self, _database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        let (schema, table) = owned(schema, table);
        self.with_meta(move |c| {
            Ok(TableDetails {
                summary: catalog::table(c, &schema, &table)?,
                columns: catalog::columns(c, &schema, &table)?,
                indexes: catalog::indexes(c, &schema, &table)?,
                relations_out: catalog::relations(c, &schema, &table, false)?,
                relations_in: catalog::relations(c, &schema, &table, true)?,
            })
        })
        .await
    }

    async fn table_ddl(&self, _database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        let (schema, table) = owned(schema, table);
        self.with_meta(move |c| catalog::ddl(c, &schema, &table)).await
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

    /// La base es local: no hace falta avisar de consultas caras.
    async fn estimate(&self, _database: &str, _sql: &str) -> Result<Option<QueryEstimate>, AppError> {
        Ok(None)
    }

    fn quote_ident(&self, name: &str) -> String {
        values::ident(name)
    }

    fn quote_literal(&self, value: &str) -> String {
        values::literal(value)
    }

    fn quote_binary(&self, hex: &str) -> String {
        format!("from_hex('{hex}')")
    }

    fn quote_nested(&self, value: &serde_json::Value, data_type: &str) -> String {
        super::values::nested_literal(value, data_type)
    }

    /// La edición de filas aún no está hecha para DuckDB.
    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        let reason = if self.read_only { AccessReason::ReadOnlySetting } else { AccessReason::Unsupported };
        Ok(ConnectionAccess::blocked(reason, None))
    }

    async fn close(&self) {}
}
