//! Herramientas para agentes: catálogo (nombre, descripción y esquema de argumentos) y ejecución.
//! No saben nada de MCP ni de Tauri: reciben argumentos JSON y devuelven JSON.

use std::sync::Arc;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::dtos::{OpenFilter, OpenRequest};
use super::ports::{AgentUi, SessionSource};
use crate::modules::connections::config::query_timeout_sec;
use crate::modules::connections::dtos::Connection;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, DbSession, RowSink};
use crate::modules::shared::i18n::{t, tr, Text};

/// Filas que devuelve `query` si el agente no pide otra cantidad, y el máximo.
const DEFAULT_ROWS: usize = 100;
const MAX_ROWS: usize = 1_000;
/// Textos más largos se recortan: al agente le basta el principio y ahorra contexto.
const MAX_TEXT: usize = 1_000;
const ROW_LIMIT: &str = "ROW_LIMIT";

pub struct AgentTools<'a> {
    pub connections: &'a dyn ConnectionRepository,
    pub sessions: &'a dyn SessionSource,
    pub ui: &'a dyn AgentUi,
    /// Filas recorridas sin índice a partir de las que se rechaza una consulta en producción o preproducción.
    pub heavy_rows: f64,
}

fn schema_of(props: Value, required: &[&str]) -> Value {
    json!({ "type": "object", "properties": props, "required": required, "additionalProperties": false })
}

fn connection_prop() -> Value {
    json!({ "type": "string", "description": tr!("agents.nameOrIdOfTheSaved") })
}

fn database_prop() -> Value {
    json!({ "type": "string", "description": tr!("agents.databaseIfOmittedTheConnectionsOwn") })
}

/// Catálogo de herramientas en el formato de MCP (`tools/list`).
pub fn catalog() -> Value {
    let read = json!({ "readOnlyHint": true, "openWorldHint": false });
    let open = json!({ "readOnlyHint": false, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false });
    let filters = json!({
        "type": "array",
        "description": tr!("agents.viewerFiltersCombinedWithAndValues"),
        "items": {
            "type": "object",
            "properties": {
                "column": { "type": "string" },
                "operator": { "type": "string", "enum": super::dtos::FILTER_OPERATORS },
                "value": { "type": "string", "description": tr!("agents.valueInNotInCommaSeparated") },
                "value2": { "type": "string", "description": tr!("agents.secondValueBetweenOnly") }
            },
            "required": ["column", "operator"],
            "additionalProperties": false
        }
    });
    json!([
        {
            "name": "list_connections",
            "title": tr!("agents.savedConnections"),
            "description": tr!("agents.listsTheConnectionsSavedInNodiDB"),
            "inputSchema": schema_of(json!({}), &[]),
            "annotations": read,
        },
        {
            "name": "list_databases",
            "title": tr!("agents.databases"),
            "description": tr!("agents.listsTheDatabasesOnAConnections"),
            "inputSchema": schema_of(json!({ "connection": connection_prop() }), &["connection"]),
            "annotations": read,
        },
        {
            "name": "list_tables",
            "title": tr!("agents.tables"),
            "description": tr!("agents.listsTablesAndViewsWithTheir"),
            "inputSchema": schema_of(json!({
                "connection": connection_prop(),
                "database": database_prop(),
                "schema": { "type": "string", "description": tr!("agents.schemaOptional") }
            }), &["connection"]),
            "annotations": read,
        },
        {
            "name": "describe_table",
            "title": tr!("agents.tableStructure"),
            "description": tr!("agents.columnsTypeNullsPrimaryAndForeign"),
            "inputSchema": schema_of(json!({
                "connection": connection_prop(),
                "table": { "type": "string" },
                "schema": { "type": "string", "description": tr!("agents.ifOmittedTheTableIsSearched") },
                "database": database_prop()
            }), &["connection", "table"]),
            "annotations": read,
        },
        {
            "name": "query",
            "title": tr!("agents.queryReadOnly"),
            "description": tr!("agents.runsOneSqlStatementInA"),
            "inputSchema": schema_of(json!({
                "connection": connection_prop(),
                "sql": { "type": "string", "description": tr!("agents.aSingleStatementSelectWithShow") },
                "database": database_prop(),
                "maxRows": { "type": "integer", "minimum": 1, "maximum": MAX_ROWS, "description": tr!("agents.rowsToReturn100ByDefault") }
            }), &["connection", "sql"]),
            "annotations": read,
        },
        {
            "name": "open_table",
            "title": tr!("agents.openTableInNodiDB"),
            "description": tr!("agents.opensTheTableInTheUsers"),
            "inputSchema": schema_of(json!({
                "connection": connection_prop(),
                "table": { "type": "string" },
                "schema": { "type": "string", "description": tr!("agents.ifOmittedTheTableIsSearched") },
                "database": database_prop(),
                "filters": filters,
                "where": { "type": "string", "description": tr!("agents.sqlConditionForWhatFiltersDont") }
            }), &["connection", "table"]),
            "annotations": open.clone(),
        },
        {
            "name": "open_query",
            "title": tr!("agents.openQueryInNodiDB"),
            "description": tr!("agents.opensATabInNodiDBsSql"),
            "inputSchema": schema_of(json!({
                "connection": connection_prop(),
                "sql": { "type": "string" },
                "database": database_prop()
            }), &["connection", "sql"]),
            "annotations": open,
        }
    ])
}

/// Entorno de la conexión, con el mismo criterio que la interfaz (`environmentOf`): el guardado o, en
/// conexiones antiguas, producción si es roja o está en la carpeta «Producción».
pub fn environment_of(c: &Connection) -> &'static str {
    let text = |k: &str| c.rest.get(k).and_then(Value::as_str).unwrap_or("");
    match text("environment") {
        "development" => "development",
        "testing" => "testing",
        "staging" => "staging",
        "production" => "production",
        _ => {
            let folder = text("folder").trim().to_lowercase();
            if text("color") == "red" || folder == "producción" || folder == "produccion" { "production" } else { "development" }
        }
    }
}

fn sensitive(environment: &str) -> bool {
    matches!(environment, "production" | "staging")
}

fn invalid(message: impl Into<Text>) -> AppError {
    AppError::new(message).with_code("VALIDATION")
}

fn parse<T: for<'de> Deserialize<'de>>(args: &Value) -> Result<T, AppError> {
    let args = if args.is_null() { json!({}) } else { args.clone() };
    serde_json::from_value(args).map_err(|e| invalid(t!("agents.invalidArguments", e = e)))
}

#[derive(Deserialize)]
struct ConnArgs {
    connection: String,
}

#[derive(Deserialize)]
struct TablesArgs {
    connection: String,
    database: Option<String>,
    schema: Option<String>,
}

#[derive(Deserialize)]
struct TableArgs {
    connection: String,
    table: String,
    schema: Option<String>,
    database: Option<String>,
    #[serde(default)]
    filters: Vec<OpenFilter>,
    #[serde(rename = "where")]
    where_sql: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QueryArgs {
    connection: String,
    sql: String,
    database: Option<String>,
    max_rows: Option<usize>,
}

impl AgentTools<'_> {
    pub async fn call(&self, name: &str, args: &Value) -> Result<Value, AppError> {
        match name {
            "list_connections" => self.list_connections(),
            "list_databases" => self.list_databases(parse(args)?).await,
            "list_tables" => self.list_tables(parse(args)?).await,
            "describe_table" => self.describe_table(parse(args)?).await,
            "query" => self.query(parse(args)?).await,
            "open_table" => self.open_table(parse(args)?).await,
            "open_query" => self.open_query(parse(args)?),
            other => Err(invalid(t!("agents.unknownTool", other = other))),
        }
    }

    /// Por id o, si no, por nombre (sin distinguir mayúsculas).
    pub fn resolve(&self, key: &str) -> Result<Connection, AppError> {
        let all = self.connections.list()?;
        if let Some(c) = all.iter().find(|c| c.id == key) {
            return Ok(c.clone());
        }
        let key = key.trim().to_lowercase();
        let matches: Vec<&Connection> = all.iter().filter(|c| c.name.trim().to_lowercase() == key).collect();
        match matches.as_slice() {
            [one] => Ok((*one).clone()),
            [] => {
                let names: Vec<&str> = all.iter().map(|c| c.name.as_str()).collect();
                Err(AppError::new(t!("agents.theresNoConnectionCalledConnections", key = key, names = names.join(", "))).with_code("NOT_FOUND"))
            }
            _ => Err(invalid(t!("agents.thereAreSeveralConnectionsCalledUse", key = key))),
        }
    }

    fn list_connections(&self) -> Result<Value, AppError> {
        let list: Vec<Value> = self
            .connections
            .list()?
            .iter()
            .map(|c| {
                json!({
                    "id": c.id,
                    "name": c.name,
                    "engine": c.engine,
                    "environment": environment_of(c),
                    "database": c.rest.get("database").and_then(Value::as_str).unwrap_or(""),
                    "readOnly": c.rest.get("readOnly").and_then(Value::as_bool).unwrap_or(false),
                })
            })
            .collect();
        Ok(json!({ "connections": list }))
    }

    async fn open_session(&self, c: &Connection) -> Result<Arc<dyn DbSession>, AppError> {
        self.sessions.session(&c.id).await
    }

    fn database(c: &Connection, given: Option<String>) -> String {
        given
            .filter(|d| !d.trim().is_empty())
            .unwrap_or_else(|| c.rest.get("database").and_then(Value::as_str).unwrap_or("").to_string())
    }

    async fn list_databases(&self, a: ConnArgs) -> Result<Value, AppError> {
        let c = self.resolve(&a.connection)?;
        let dbs = self.open_session(&c).await?.list_databases().await?;
        Ok(json!({ "databases": dbs.into_iter().map(|d| d.name).collect::<Vec<_>>() }))
    }

    async fn list_tables(&self, a: TablesArgs) -> Result<Value, AppError> {
        let c = self.resolve(&a.connection)?;
        let session = self.open_session(&c).await?;
        let db = Self::database(&c, a.database);
        let schemas = match a.schema.filter(|s| !s.trim().is_empty()) {
            Some(s) => vec![s],
            None => session.list_schemas(&db).await?.into_iter().map(|s| s.name).collect(),
        };
        let mut tables = Vec::new();
        for schema in &schemas {
            for t in session.list_tables(&db, schema).await? {
                tables.push(json!({ "schema": t.schema, "name": t.name, "kind": t.kind, "estimatedRows": t.estimated_rows }));
            }
        }
        Ok(json!({ "database": db, "tables": tables }))
    }

    /// Esquema de la tabla: el dado o el primero que la contenga.
    async fn locate(&self, session: &dyn DbSession, db: &str, table: &str, schema: Option<String>) -> Result<String, AppError> {
        if let Some(s) = schema.filter(|s| !s.trim().is_empty()) {
            return Ok(s);
        }
        for s in session.list_schemas(db).await? {
            let tables = session.list_tables(db, &s.name).await?;
            if tables.iter().any(|t| t.name == table) || tables.iter().any(|t| t.name.eq_ignore_ascii_case(table)) {
                return Ok(s.name);
            }
        }
        Err(AppError::new(t!("agents.couldntFindTheTableUseList", table = table)).with_code("NOT_FOUND"))
    }

    async fn describe_table(&self, a: TableArgs) -> Result<Value, AppError> {
        let c = self.resolve(&a.connection)?;
        let session = self.open_session(&c).await?;
        let db = Self::database(&c, a.database);
        let schema = self.locate(session.as_ref(), &db, &a.table, a.schema).await?;
        let details = session.table_details(&db, &schema, &a.table).await?;
        serde_json::to_value(details).map_err(|e| AppError::new(e.to_string()))
    }

    async fn query(&self, a: QueryArgs) -> Result<Value, AppError> {
        if a.sql.trim().is_empty() {
            return Err(invalid(t!("agents.theQuerySqlIsMissing")));
        }
        let c = self.resolve(&a.connection)?;
        let environment = environment_of(&c);
        let session = self.open_session(&c).await?;
        let db = Self::database(&c, a.database);
        if sensitive(environment) {
            // Si el plan falla (SQL inválido, motor sin plan…), la propia ejecución dará el error.
            if let Ok(Some(e)) = session.estimate(&db, &a.sql).await {
                if e.scanned_rows >= self.heavy_rows {
                    let tables: Vec<String> = e.full_scans.iter().map(|s| tr!("agents.rows", table = s.table, rows = format!("{:.0}", s.rows))).collect();
                    return Err(AppError::new(t!("agents.queryRejectedInThePlanEstimates", environment = environment, scanned_rows = format!("{:.0}", e.scanned_rows), tables = tables.join(", "))).with_code("HEAVY_QUERY"));
                }
            }
        }
        let timeout = query_timeout_sec(&c.rest).min(300);
        let max = a.max_rows.unwrap_or(DEFAULT_ROWS).clamp(1, MAX_ROWS);
        let mut sink = Collect { max, columns: Vec::new(), rows: Vec::new(), truncated: false };
        let cancel = CancellationToken::new();
        let timer = {
            let cancel = cancel.clone();
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_secs(timeout)).await;
                cancel.cancel();
            })
        };
        let result = session.stream(&db, &a.sql, cancel.clone(), &mut sink).await;
        timer.abort();
        match result {
            Ok(_) => {}
            Err(e) if e.code.as_deref() == Some(ROW_LIMIT) => {}
            Err(e) if e.code.as_deref() == Some("CANCELLED") && cancel.is_cancelled() => {
                return Err(AppError::new(t!("agents.theQueryExceededSAndWas", timeout = timeout)).with_code("TIMEOUT"));
            }
            Err(e) => return Err(e),
        }
        Ok(json!({
            "environment": environment,
            "columns": sink.columns.iter().map(|c| json!({ "name": c.name, "type": c.data_type })).collect::<Vec<_>>(),
            "rows": sink.rows,
            "rowCount": sink.rows.len(),
            "truncated": sink.truncated,
        }))
    }

    async fn open_table(&self, a: TableArgs) -> Result<Value, AppError> {
        let c = self.resolve(&a.connection)?;
        let filters = a.filters.into_iter().map(OpenFilter::validated).collect::<Result<Vec<_>, _>>()?;
        let session = self.open_session(&c).await?;
        let db = Self::database(&c, a.database.clone());
        let schema = self.locate(session.as_ref(), &db, &a.table, a.schema).await?;
        let columns = session.list_columns(&db, &schema, &a.table).await?;
        if let Some(f) = filters.iter().find(|f| !columns.iter().any(|col| col.name == f.column)) {
            let names: Vec<&str> = columns.iter().map(|c| c.name.as_str()).collect();
            return Err(invalid(t!("agents.theTableDoesntHaveTheColumn", column = f.column, names = names.join(", "))));
        }
        let where_sql = match a.where_sql.as_deref().map(str::trim).filter(|w| !w.is_empty()) {
            Some(w) => Some(Self::check_where(session.as_ref(), &db, &schema, &a.table, w).await?),
            None => None,
        };
        let n = filters.len();
        let has_where = where_sql.is_some();
        self.ui.open(OpenRequest::Table { connection_id: c.id.clone(), database: a.database, schema: schema.clone(), table: a.table.clone(), filters, where_sql })?;
        Ok(json!({ "opened": format!("{schema}.{}", a.table), "connection": c.name, "filters": n, "where": has_where }))
    }

    /// La condición tiene que ser una sola expresión válida para esa tabla: se prueba con `AND 1 = 0` (sin leer
    /// filas) en una transacción de solo lectura. Sin `;` ni comentarios, que podrían cortar o anular el resto de la
    /// consulta del visor (orden y paginación).
    async fn check_where(session: &dyn DbSession, db: &str, schema: &str, table: &str, condition: &str) -> Result<String, AppError> {
        let condition = condition.strip_prefix("WHERE ").or_else(|| condition.strip_prefix("where ")).unwrap_or(condition).trim();
        if condition.contains(';') || condition.contains("--") || condition.contains("/*") {
            return Err(invalid(t!("agents.theWhereConditionCantContainSemicolons")));
        }
        let sql = format!(
            "SELECT * FROM {}.{} WHERE ({condition}) AND 1 = 0",
            session.quote_ident(schema),
            session.quote_ident(table)
        );
        let mut sink = Collect { max: 1, columns: Vec::new(), rows: Vec::new(), truncated: false };
        let cancel = CancellationToken::new();
        let timer = {
            let cancel = cancel.clone();
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_secs(10)).await;
                cancel.cancel();
            })
        };
        let checked = session.stream(db, &sql, cancel, &mut sink).await;
        timer.abort();
        match checked {
            Ok(_) => Ok(condition.to_string()),
            Err(e) if e.code.as_deref() == Some(ROW_LIMIT) => Ok(condition.to_string()),
            Err(e) => {
                let text = t!("agents.theWhereConditionIsntValidFor", schema = schema, table = table, message = e.message);
                Err(e.with_text(text))
            }
        }
    }

    fn open_query(&self, a: QueryArgs) -> Result<Value, AppError> {
        if a.sql.trim().is_empty() {
            return Err(invalid(t!("agents.theQuerySqlIsMissing")));
        }
        let c = self.resolve(&a.connection)?;
        self.ui.open(OpenRequest::Query { connection_id: c.id.clone(), database: a.database, sql: a.sql })?;
        Ok(json!({ "opened": "editor", "connection": c.name, "executed": false }))
    }
}

/// Junta hasta `max` filas; al pasarse corta la lectura (la transacción de solo lectura se descarta).
struct Collect {
    max: usize,
    columns: Vec<ColumnMeta>,
    rows: Vec<Vec<Value>>,
    truncated: bool,
}

fn shorten(v: Value) -> Value {
    match v {
        Value::String(s) if s.chars().count() > MAX_TEXT => Value::String(format!("{}…", s.chars().take(MAX_TEXT).collect::<String>())),
        other => other,
    }
}

impl RowSink for Collect {
    fn columns(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        self.columns = columns.to_vec();
        Ok(())
    }

    fn rows(&mut self, rows: Vec<Vec<Value>>) -> Result<(), AppError> {
        let room = self.max - self.rows.len();
        let more = rows.len() > room;
        self.rows.extend(rows.into_iter().take(room).map(|r| r.into_iter().map(shorten).collect()));
        if more {
            self.truncated = true;
            return Err(AppError::new(t!("agents.rowLimit")).with_code(ROW_LIMIT));
        }
        Ok(())
    }
}
