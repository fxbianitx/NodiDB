//! Comandos del editor SQL y del visor de tablas.

use tauri::State;

use crate::app::AppState;
use crate::modules::query::dtos::{OrderBy, QueryEstimate, RunQueryRequest, RunQueryResponse, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::totals::{count_table, RowTotal};
use crate::modules::shared::errors::AppError;

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn run_query(
    state: State<'_, AppState>,
    run_id: String,
    connection_id: String,
    database: Option<String>,
    sql: String,
    limit: Option<u64>,
    offset: Option<u64>,
    timeout_sec: Option<u64>,
) -> Result<RunQueryResponse, AppError> {
    let session = state.session(&connection_id).await?;
    let req = RunQueryRequest { database: database.unwrap_or_default(), sql, limit, offset: offset.unwrap_or(0), timeout_sec };
    let cancel = state.runs.start(&run_id);
    let result = session.run(&req, cancel).await;
    state.runs.finish(&run_id);
    Ok(RunQueryResponse { run_id, results: result? })
}

/// Plan de una consulta sin ejecutarla, para avisar antes de lanzar una consulta pesada.
#[tauri::command]
pub async fn estimate_query(
    state: State<'_, AppState>,
    connection_id: String,
    database: Option<String>,
    sql: String,
) -> Result<Option<QueryEstimate>, AppError> {
    let session = state.session(&connection_id).await?;
    session.estimate(&database.unwrap_or_default(), &sql).await
}

#[tauri::command]
pub fn cancel_query(state: State<'_, AppState>, run_id: String) -> Result<(), AppError> {
    if !state.runs.cancel(&run_id) {
        state.reads.cancel(&run_id);
    }
    Ok(())
}

/// Una página de una tabla. Se para con `cancel_query(run_id)`.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn get_table_data(
    state: State<'_, AppState>,
    run_id: String,
    connection_id: String,
    database: Option<String>,
    schema: String,
    table: String,
    filters: Vec<TableFilter>,
    raw_where: Option<String>,
    order_by: Option<OrderBy>,
    limit: u64,
    offset: u64,
) -> Result<TableDataResponse, AppError> {
    let req = TableDataRequest { database: database.unwrap_or_default(), schema, table, filters, raw_where, order_by, limit, offset };
    let cancel = state.reads.start(&run_id);
    let result = async { state.session(&connection_id).await?.table_data(&req, cancel).await }.await;
    state.reads.finish(&run_id);
    result
}

/// Cuántas filas tiene la tabla con esos filtros, con tope de filas y de tiempo salvo con `all`. Se para con `cancel_query(run_id)`.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn count_table_rows(
    state: State<'_, AppState>,
    run_id: String,
    connection_id: String,
    database: Option<String>,
    schema: String,
    table: String,
    filters: Vec<TableFilter>,
    raw_where: Option<String>,
    all: bool,
) -> Result<RowTotal, AppError> {
    let req = TableDataRequest { database: database.unwrap_or_default(), schema, table, filters, raw_where, order_by: None, limit: 0, offset: 0 };
    let cancel = state.reads.start(&run_id);
    let result = async { count_table(state.session(&connection_id).await?, req, all, cancel).await }.await;
    state.reads.finish(&run_id);
    result
}

/// ¿Hay consultas o exportaciones en marcha en alguna ventana? (antes de reiniciar para actualizar).
#[tauri::command]
pub fn has_running_queries(state: State<'_, AppState>) -> Result<bool, AppError> {
    Ok(state.runs.any())
}
