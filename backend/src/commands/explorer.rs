//! Comandos del explorador: piden la sesión de la conexión y delegan en el driver.

use tauri::State;

use crate::app::AppState;
use crate::modules::explorer::dtos::{ColumnInfo, DatabaseInfo, FunctionSummary, SchemaGraph, SchemaInfo, TableDetails, TableSummary};
use crate::modules::explorer::queries::schema_graph;
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

#[tauri::command]
pub async fn list_databases(state: State<'_, AppState>, connection_id: String) -> R<Vec<DatabaseInfo>> {
    state.session(&connection_id).await?.list_databases().await
}

/// `engine` solo lo usa el mock; aquí se ignora.
#[tauri::command]
pub async fn list_schemas(state: State<'_, AppState>, connection_id: String, database: Option<String>) -> R<Vec<SchemaInfo>> {
    state.session(&connection_id).await?.list_schemas(&database.unwrap_or_default()).await
}

#[tauri::command]
pub async fn list_tables(state: State<'_, AppState>, connection_id: String, database: Option<String>, schema: String) -> R<Vec<TableSummary>> {
    state.session(&connection_id).await?.list_tables(&database.unwrap_or_default(), &schema).await
}

#[tauri::command]
pub async fn list_columns(
    state: State<'_, AppState>,
    connection_id: String,
    database: Option<String>,
    schema: String,
    table: String,
) -> R<Vec<ColumnInfo>> {
    state.session(&connection_id).await?.list_columns(&database.unwrap_or_default(), &schema, &table).await
}

#[tauri::command]
pub async fn list_functions(state: State<'_, AppState>, connection_id: String, database: Option<String>, schema: String) -> R<Vec<FunctionSummary>> {
    state.session(&connection_id).await?.list_functions(&database.unwrap_or_default(), &schema).await
}

#[tauri::command]
pub async fn get_table_details(
    state: State<'_, AppState>,
    connection_id: String,
    database: Option<String>,
    schema: String,
    table: String,
) -> R<TableDetails> {
    state.session(&connection_id).await?.table_details(&database.unwrap_or_default(), &schema, &table).await
}

#[tauri::command]
pub async fn get_table_ddl(state: State<'_, AppState>, connection_id: String, database: Option<String>, schema: String, table: String) -> R<String> {
    state.session(&connection_id).await?.table_ddl(&database.unwrap_or_default(), &schema, &table).await
}

#[tauri::command]
pub async fn get_schema_relations(state: State<'_, AppState>, connection_id: String, database: Option<String>, schema: String) -> R<SchemaGraph> {
    let session = state.session(&connection_id).await?;
    schema_graph(session.as_ref(), &database.unwrap_or_default(), &schema).await
}
