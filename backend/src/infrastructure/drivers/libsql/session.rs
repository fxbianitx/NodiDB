//! Sesión de libSQL: sin conexión fija (HTTP). Cancelar o pasar el tiempo máximo corta la petición.

use std::future::Future;
use std::time::Duration;

use async_trait::async_trait;
use tokio_util::sync::CancellationToken;

use super::client::Client;
use super::{catalog, run, table_data, values};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess};
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary};
use crate::modules::query::dtos::{QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbSession, RowSink};
use crate::modules::shared::i18n::t;

pub struct LibSqlSession {
    pub client: Client,
    pub name: String,
    pub read_only: bool,
    pub timeout: u64,
}

async fn guarded<T>(client: &Client, timeout_sec: u64, cancel: CancellationToken, job: impl Future<Output = Result<T, AppError>>) -> Result<T, AppError> {
    let limit = async {
        if timeout_sec == 0 {
            std::future::pending::<()>().await
        } else {
            tokio::time::sleep(Duration::from_secs(timeout_sec)).await
        }
    };
    let err = tokio::select! {
        r = job => return r,
        _ = cancel.cancelled() => AppError::cancelled(),
        _ = limit => AppError::new(t!("driver.theQueryExceededTheTimeLimit", timeout_sec = timeout_sec)).with_code("TIMEOUT"),
    };
    client.http.silent();
    Err(err)
}

fn schema(s: &str) -> &str {
    if s.is_empty() { "main" } else { s }
}

#[async_trait]
impl DbSession for LibSqlSession {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError> {
        Ok(vec![DatabaseInfo { name: self.name.clone() }])
    }

    async fn list_schemas(&self, _database: &str) -> Result<Vec<SchemaInfo>, AppError> {
        catalog::schemas(&self.client).await
    }

    async fn list_tables(&self, _database: &str, s: &str) -> Result<Vec<TableSummary>, AppError> {
        catalog::tables(&self.client, schema(s), None).await
    }

    async fn list_columns(&self, _database: &str, s: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError> {
        catalog::columns(&self.client, schema(s), table).await
    }

    /// SQLite no tiene funciones guardadas en la base.
    async fn list_functions(&self, _database: &str, _schema: &str) -> Result<Vec<FunctionSummary>, AppError> {
        Ok(Vec::new())
    }

    async fn table_details(&self, _database: &str, s: &str, table: &str) -> Result<TableDetails, AppError> {
        let (c, s) = (&self.client, schema(s));
        Ok(TableDetails {
            summary: catalog::table(c, s, table).await?,
            columns: catalog::columns(c, s, table).await?,
            indexes: catalog::indexes(c, s, table).await?,
            relations_out: catalog::relations(c, s, table, false).await?,
            relations_in: catalog::relations(c, s, table, true).await?,
        })
    }

    async fn table_ddl(&self, _database: &str, s: &str, table: &str) -> Result<String, AppError> {
        catalog::ddl(&self.client, schema(s), table).await
    }

    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError> {
        let timeout = req.timeout_sec.unwrap_or(self.timeout);
        guarded(&self.client, timeout, cancel, run::run_statements(&self.client, req, self.read_only)).await
    }

    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError> {
        guarded(&self.client, self.timeout, cancel, table_data::table_data(&self.client, req, self.read_only)).await
    }

    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError> {
        guarded(&self.client, self.timeout, cancel, table_data::table_count(&self.client, req, cap, self.read_only)).await
    }

    async fn stream(&self, _database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError> {
        guarded(&self.client, 0, cancel, run::stream(&self.client, sql, sink)).await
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

    /// La edición de filas aún no está hecha para libSQL.
    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        let reason = if self.read_only { AccessReason::ReadOnlySetting } else { AccessReason::Unsupported };
        Ok(ConnectionAccess::blocked(reason, None))
    }

    async fn close(&self) {}
}
