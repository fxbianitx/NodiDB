//! Comandos de consultas guardadas. Finos: deserializan y llaman al módulo.

use tauri::State;

use crate::app::AppState;
use crate::modules::saved_queries::dtos::{SavedQuery, SavedQueryPatch};
use crate::modules::saved_queries::SavedQueries;
use crate::modules::shared::errors::AppError;

fn saved(state: &AppState) -> SavedQueries<'_> {
    SavedQueries { repo: state.saved_queries.as_ref() }
}

#[tauri::command(async)]
pub fn list_saved_queries(state: State<'_, AppState>) -> Result<Vec<SavedQuery>, AppError> {
    saved(&state).list()
}

/// Sin `id` crea; con `id` cambia solo los campos de `data`.
#[tauri::command(async)]
pub fn save_saved_query(state: State<'_, AppState>, id: Option<String>, data: SavedQueryPatch) -> Result<SavedQuery, AppError> {
    saved(&state).save(id.as_deref(), data)
}

#[tauri::command(async)]
pub fn delete_saved_query(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    saved(&state).delete(&id)
}

/// Una sola vez: las consultas que la app guardaba antes en la ventana.
#[tauri::command(async)]
pub fn import_saved_queries(state: State<'_, AppState>, queries: Vec<SavedQuery>) -> Result<usize, AppError> {
    saved(&state).import(&queries)
}
