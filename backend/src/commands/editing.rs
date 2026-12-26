//! Permisos de escritura y edición de filas del visor de tablas (solo desde la app: los agentes no editan).

use tauri::State;

use crate::app::AppState;
use crate::modules::editing::dtos::{ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult};
use crate::modules::shared::errors::AppError;

/// ¿Se puede escribir con esta conexión? Para la barra de estado.
#[tauri::command]
pub async fn get_connection_access(state: State<'_, AppState>, connection_id: String, database: Option<String>) -> Result<ConnectionAccess, AppError> {
    let session = state.session(&connection_id).await?;
    session.connection_access(&database.unwrap_or_default()).await
}

/// ¿Se pueden editar las filas de esta tabla?
#[tauri::command]
pub async fn get_table_access(
    state: State<'_, AppState>,
    connection_id: String,
    database: Option<String>,
    schema: String,
    table: String,
) -> Result<TableAccess, AppError> {
    let session = state.session(&connection_id).await?;
    session.table_access(&database.unwrap_or_default(), &schema, &table).await
}

/// Guarda los cambios de una o varias filas en una transacción (o, con `dryRun`, solo devuelve las sentencias).
#[tauri::command]
pub async fn update_rows(state: State<'_, AppState>, connection_id: String, request: UpdateRowsRequest) -> Result<UpdateRowsResult, AppError> {
    let session = state.session(&connection_id).await?;
    session.update_rows(&request).await
}
