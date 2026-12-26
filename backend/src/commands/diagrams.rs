//! Comandos de diagramas ER (guardados y posiciones por esquema). Finos: deserializan y llaman al módulo.

use serde_json::{Map, Value};
use tauri::State;

use crate::app::AppState;
use crate::modules::diagrams::dtos::{ErLayout, SavedDiagram};
use crate::modules::diagrams::Diagrams;
use crate::modules::shared::errors::AppError;

fn diagrams(state: &AppState) -> Diagrams<'_> {
    Diagrams { repo: state.diagrams.as_ref() }
}

#[tauri::command(async)]
pub fn list_saved_diagrams(state: State<'_, AppState>) -> Result<Vec<SavedDiagram>, AppError> {
    diagrams(&state).list()
}

#[tauri::command(async)]
pub fn get_saved_diagram(state: State<'_, AppState>, id: String) -> Result<SavedDiagram, AppError> {
    diagrams(&state).get(&id)
}

#[tauri::command(async)]
pub fn create_saved_diagram(state: State<'_, AppState>, draft: Map<String, Value>) -> Result<SavedDiagram, AppError> {
    diagrams(&state).create(draft)
}

#[tauri::command(async)]
pub fn update_saved_diagram(state: State<'_, AppState>, id: String, patch: Map<String, Value>) -> Result<SavedDiagram, AppError> {
    diagrams(&state).update(&id, patch)
}

#[tauri::command(async)]
pub fn delete_saved_diagram(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    diagrams(&state).delete(&id)
}

#[tauri::command(async)]
pub fn get_er_layout(state: State<'_, AppState>, connection_id: String, database: String, schema: String) -> Result<Option<Value>, AppError> {
    diagrams(&state).layout(&connection_id, &database, &schema)
}

/// `positions: null` borra las posiciones guardadas.
#[tauri::command(async)]
pub fn save_er_layout(
    state: State<'_, AppState>,
    connection_id: String,
    database: String,
    schema: String,
    positions: Option<Value>,
) -> Result<(), AppError> {
    diagrams(&state).save_layout(&connection_id, &database, &schema, positions)
}

/// Una sola vez: lo que la app guardaba antes en la ventana.
#[tauri::command(async)]
pub fn import_diagrams(state: State<'_, AppState>, saved: Option<Vec<SavedDiagram>>, layouts: Option<Vec<ErLayout>>) -> Result<usize, AppError> {
    diagrams(&state).import(&saved.unwrap_or_default(), &layouts.unwrap_or_default())
}
