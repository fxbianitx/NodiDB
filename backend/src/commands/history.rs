//! Comandos del historial de ejecuciones. Finos: deserializan y llaman al módulo.

use tauri::State;

use crate::app::AppState;
use crate::modules::history::dtos::HistoryEntry;
use crate::modules::history::History;
use crate::modules::shared::errors::AppError;

fn history(state: &AppState) -> History<'_> {
    History { repo: state.history.as_ref() }
}

#[tauri::command(async)]
pub fn list_history(state: State<'_, AppState>) -> Result<Vec<HistoryEntry>, AppError> {
    history(&state).list()
}

#[tauri::command(async)]
pub fn add_history_entry(state: State<'_, AppState>, entry: HistoryEntry, max: Option<usize>) -> Result<(), AppError> {
    history(&state).add(&entry, max)
}

#[tauri::command(async)]
pub fn delete_history_entry(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    history(&state).delete(&id)
}

#[tauri::command(async)]
pub fn clear_history(state: State<'_, AppState>) -> Result<(), AppError> {
    history(&state).clear()
}

/// Una sola vez: el historial que la app guardaba antes en la ventana.
#[tauri::command(async)]
pub fn import_history(state: State<'_, AppState>, entries: Vec<HistoryEntry>) -> Result<usize, AppError> {
    history(&state).import(&entries)
}
