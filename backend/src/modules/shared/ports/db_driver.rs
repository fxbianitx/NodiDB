//! Port central: cómo habla el backend con un motor de base de datos, sin saber cuál es.
//! Cada motor es un adaptador en `infrastructure/drivers/<motor>/` (mismo patrón de estrategia que
//! `connections/engines/` en el frontend).

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;

use async_trait::async_trait;
use serde_json::{Map, Value};
use tokio_util::sync::CancellationToken;

use crate::modules::explorer::dtos::{
    ColumnInfo, DatabaseInfo, FunctionSummary, SchemaInfo, TableDetails, TableSummary,
};
use crate::modules::editing::dtos::{AccessReason, ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{ColumnMeta, QueryEstimate, QueryResult, RunQueryRequest, TableDataRequest, TableDataResponse};
use crate::modules::query::totals::RowTotal;
use crate::modules::shared::errors::AppError;

/// Todo lo necesario para abrir una conexión: campos del formulario + secretos ya resueltos.
#[derive(Debug, Clone, Default)]
pub struct ConnectConfig {
    #[allow(dead_code)] // lo usarán los drivers que sirven a varios motores
    pub engine: String,
    pub host: String,
    pub port: u16,
    pub database: String,
    pub user: String,
    pub file_path: String,
    pub auth_method: String,
    /// `opt.*` y `auth.*` del formulario.
    pub params: Map<String, Value>,
    pub secrets: HashMap<String, String>,
    pub ssl: SslSettings,
    pub ssh: SshSettings,
    /// Dirección a la que conectar de verdad (el extremo local del túnel SSH). `host` y `port` siguen siendo los
    /// del servidor: se usan para verificar su certificado TLS y para `.pgpass`.
    pub dial: Option<SocketAddr>,
    pub read_only: bool,
    pub connect_timeout_sec: u64,
    pub query_timeout_sec: u64,
}

#[derive(Debug, Clone, Default)]
pub struct SslSettings {
    pub mode: String,
    pub ca_path: String,
    pub cert_path: String,
    pub key_path: String,
    pub reject_unauthorized: bool,
}

/// Túnel SSH (servidor intermedio). Los secretos (`sshPassword`, `sshPassphrase`) van en `ConnectConfig.secrets`.
#[derive(Debug, Clone, Default)]
pub struct SshSettings {
    pub enabled: bool,
    pub host: String,
    pub port: u16,
    pub user: String,
    /// `key`, `password` o `agent`.
    pub auth_method: String,
    pub key_path: String,
}

impl ConnectConfig {
    pub fn param_str(&self, key: &str) -> Option<&str> {
        self.params.get(key).and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty())
    }
}

pub struct ServerInfo {
    pub version: String,
    pub latency_ms: u64,
}

#[async_trait]
pub trait DbDriver: Send + Sync {
    /// Abre una conexión de prueba, pregunta la versión y la cierra.
    async fn test(&self, config: &ConnectConfig) -> Result<ServerInfo, AppError>;
    /// Abre la sesión (pool) y comprueba que se puede conectar.
    async fn open(&self, config: ConnectConfig) -> Result<Arc<dyn DbSession>, AppError>;
    /// Puerto del motor si el formulario no trae ninguno. `None`: el motor no usa red (SQLite).
    fn default_port(&self) -> Option<u16>;
}

/// Una conexión abierta. `database` vacío = la base por defecto de la conexión.
#[async_trait]
pub trait DbSession: Send + Sync {
    async fn list_databases(&self) -> Result<Vec<DatabaseInfo>, AppError>;
    async fn list_schemas(&self, database: &str) -> Result<Vec<SchemaInfo>, AppError>;
    async fn list_tables(&self, database: &str, schema: &str) -> Result<Vec<TableSummary>, AppError>;
    async fn list_columns(&self, database: &str, schema: &str, table: &str) -> Result<Vec<ColumnInfo>, AppError>;
    async fn list_functions(&self, database: &str, schema: &str) -> Result<Vec<FunctionSummary>, AppError>;
    async fn table_details(&self, database: &str, schema: &str, table: &str) -> Result<TableDetails, AppError>;
    async fn table_ddl(&self, database: &str, schema: &str, table: &str) -> Result<String, AppError>;
    /// Detalle de todas las tablas de un esquema en pocas consultas (diagrama ER). `None`: el motor no lo tiene
    /// y se pide tabla a tabla. `relations_in` solo trae las que vienen del mismo esquema.
    async fn schema_details(&self, _database: &str, _schema: &str) -> Result<Option<Vec<TableDetails>>, AppError> {
        Ok(None)
    }
    /// Un resultado por sentencia. Al cancelar, debe parar la consulta en el servidor.
    async fn run(&self, req: &RunQueryRequest, cancel: CancellationToken) -> Result<Vec<QueryResult>, AppError>;
    /// Una página de una tabla. Al cancelar, debe parar en el servidor.
    async fn table_data(&self, req: &TableDataRequest, cancel: CancellationToken) -> Result<TableDataResponse, AppError>;
    /// Cuántas filas cumplen los filtros de `req`. Con `cap` no cuenta más allá, y sin filtros puede dar la estimación del servidor.
    /// Al cancelar, debe parar en el servidor.
    async fn table_count(&self, req: &TableDataRequest, cap: Option<i64>, cancel: CancellationToken) -> Result<RowTotal, AppError>;
    /// Ejecuta UNA sentencia y entrega todas sus filas por lotes, sin límite ni tiempo máximo (exportar).
    /// Al cancelar, debe parar la consulta en el servidor. Devuelve cuántas filas entregó.
    async fn stream(&self, database: &str, sql: &str, cancel: CancellationToken, sink: &mut dyn RowSink) -> Result<u64, AppError>;
    /// Plan de la sentencia sin ejecutarla (EXPLAIN). `None` si el motor no da estimaciones útiles.
    async fn estimate(&self, database: &str, sql: &str) -> Result<Option<QueryEstimate>, AppError>;
    /// Nombre citado según el motor (`"x"`, `` `x` ``…), para generar SQL.
    fn quote_ident(&self, name: &str) -> String;
    /// Texto como literal SQL del motor (`'…'` con el escape que toque).
    fn quote_literal(&self, value: &str) -> String;
    /// Binario como literal SQL del motor, a partir de su hexadecimal.
    fn quote_binary(&self, hex: &str) -> String {
        format!("X'{hex}'")
    }
    fn quote_bool(&self, value: bool) -> &'static str {
        if value { "TRUE" } else { "FALSE" }
    }
    /// Texto de una columna de ese tipo. En las JSON, donde llega sin comillas, se le devuelven.
    fn quote_text(&self, value: &str, _data_type: &str) -> String {
        self.quote_literal(value)
    }
    /// Lista o estructura (llega como JSON) como literal SQL para una columna de ese tipo. Por defecto, su JSON.
    fn quote_nested(&self, value: &Value, _data_type: &str) -> String {
        self.quote_literal(&value.to_string())
    }
    /// ¿Se puede escribir con esta conexión? (ajuste «Solo lectura», réplica, servidor o archivo de solo lectura).
    async fn connection_access(&self, _database: &str) -> Result<ConnectionAccess, AppError> {
        Ok(ConnectionAccess::blocked(AccessReason::Unsupported, None))
    }
    /// ¿Se pueden editar las filas de esta tabla? Clave primaria, columnas de solo lectura y permisos.
    async fn table_access(&self, _database: &str, _schema: &str, _table: &str) -> Result<TableAccess, AppError> {
        Ok(TableAccess::blocked(AccessReason::Unsupported))
    }
    /// Cambia una o varias filas por su clave primaria, todas o ninguna (ver `modules::editing`). Con `dry_run`, solo devuelve las sentencias.
    async fn update_rows(&self, _req: &UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
        Err(AppError::new(AccessReason::Unsupported.message()).with_code("READ_ONLY"))
    }
    async fn close(&self);
}

/// Destino de `DbSession::stream`: primero las columnas, luego lotes de filas. Un error corta la lectura.
pub trait RowSink: Send {
    /// Cómo quiere las celdas: como en pantalla, o enteras (exportar).
    fn cells(&self) -> Cells {
        Cells::shown()
    }
    fn columns(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError>;
    fn rows(&mut self, rows: Vec<Vec<Value>>) -> Result<(), AppError>;
}

/// Filas por lote al exportar.
pub const STREAM_BATCH: usize = 1_000;

/// Registro de drivers por motor (`postgres`, …). Un motor sin driver devuelve `None`.
pub trait DriverRegistry: Send + Sync {
    fn driver(&self, engine: &str) -> Option<Arc<dyn DbDriver>>;
}
