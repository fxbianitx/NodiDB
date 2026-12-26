//! Sesión de ClickHouse: no hay conexión fija (HTTP); cancelar = `KILL QUERY` por `query_id` + cortar la petición.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use super::client::{Client, Query};
use super::run::{self, Exec};
use super::{catalog, table_data, values};
use crate::infrastructure::drivers::liveness::CANCEL_GRACE;
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbSession, RowSink};
use crate::modules::shared::i18n::t;

pub struct ClickHouseSession {
    pub client: Arc<Client>,
    pub database: String,
    pub read_only: bool,
    pub timeout: u64,
}

impl ClickHouseSession {
    fn db<'a>(&'a self, database: &'a str) -> &'a str {
        if database.is_empty() { &self.database } else { database }
    }

    fn exec<'a>(&'a self, database: &'a str, timeout_sec: u64, query_id: &'a str) -> Exec<'a> {
        Exec { client: &self.client, database: self.db(database), read_only: self.read_only, timeout_sec, query_id }
    }

    /// Espera `job`; al cancelar o al pasar el tiempo, mata en el servidor las consultas de este `query_id`.
    async fn guarded<T>(&self, query_id: &str, timeout_sec: u64, cancel: CancellationToken, job: impl Future<Output = Result<T, AppError>>) -> Result<T, AppError> {
        let limit = async {
            if timeout_sec == 0 {
                std::future::pending::<()>().await
            } else {
                // Un poco más que `max_execution_time`, para que normalmente avise el servidor.
                tokio::time::sleep(Duration::from_secs(timeout_sec + 2)).await
            }
        };
        let err = tokio::select! {
            r = job => return r,
            _ = cancel.cancelled() => AppError::cancelled(),
            _ = limit => AppError::new(t!("driver.theQueryExceededTheTimeLimit", timeout_sec = timeout_sec)).with_code("TIMEOUT"),
        };
        self.client.http.silent();
        let kill = Query::new("KILL QUERY WHERE startsWith(query_id, {id:String}) ASYNC", "").param("id", query_id).read_only();
        let _ = tokio::time::timeout(CANCEL_GRACE, self.client.fetch(&kill)).await;
        Err(err)
    }
}

fn new_id() -> String {
    format!("nodidb-{}", uuid::Uuid::new_v4())
}

#[async_trait]
impl DbSession for ClickHouseSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        catalog::databases(&self.client).await
    }

    /// Cada base es su único esquema.
    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        Ok(vec![SchemaInfo { name: self.db(database).to_string() }])
    }

    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError> {
        catalog::tables(&self.client, if schema.is_empty() { self.db(database) } else { schema }, None).await
    }

    async fn list_columns(&self, _database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        catalog::columns(&self.client, schema, table).await
    }

    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        catalog::functions(&self.client, if schema.is_empty() { self.db(database) } else { schema }).await
    }

    async fn table_details(&self, _database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError> {
        Ok(TableDetails {
            summary: catalog::table(&self.client, schema, table).await?,
            columns: catalog::columns(&self.client, schema, table).await?,
            indexes: catalog::indexes(&self.client, schema, table).await?,
            relations_out: Vec::new(),
            relations_in: Vec::new(),
        })
    }

    async fn table_ddl(&self, _database: &str, schema: &str, table: &str) -> Result<String, AppError> {
        catalog::ddl(&self.client, schema, table).await
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let (id, timeout) = (new_id(), req.timeout_sec.unwrap_or(self.timeout));
        let x = self.exec(&req.database, timeout, &id);
        self.guarded(&id, timeout, cancel, run::run_statements(&x, req)).await
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        let id = new_id();
        let x = self.exec(&req.database, self.timeout, &id);
        self.guarded(&id, self.timeout, cancel, table_data::table_data(&x, req)).await
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        let id = new_id();
        let x = self.exec(&req.database, self.timeout, &id);
        self.guarded(&id, self.timeout, cancel, table_data::table_count(&x, req, cap)).await
    }

    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        let id = new_id();
        let x = self.exec(database, 0, &id);
        self.guarded(&id, 0, cancel, run::stream(&x, sql, sink)).await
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

    fn quote_binary(&self, hex: &str) -> String {
        format!("unhex('{hex}')")
    }

    fn quote_nested(&self, value: &serde_json::Value, data_type: &str) -> String {
        super::values::nested_literal(value, data_type)
    }

    /// La edición de filas no se hará en ClickHouse (no tiene UPDATE por fila como los demás motores).
    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        let reason = if self.read_only { AccessReason::ReadOnlySetting } else { AccessReason::Unsupported };
        Ok(ConnectionAccess::blocked(reason, None))
    }

    async fn close(&self) {}
}
