//! Comandos de conexiones. Finos: deserializan, llaman a la action/query y devuelven el resultado.

use std::collections::HashMap;

use tauri::State;

use super::blocking;
use crate::app::AppState;
use crate::modules::connections::actions::connect::Connect;
use crate::modules::connections::actions::delete_connection::DeleteConnection;
use crate::modules::connections::actions::read_only::{ApplyReadOnly, SetReadOnly};
use crate::modules::connections::actions::save_connection::SaveConnection;
use crate::modules::connections::actions::test_connection::{TestConnection, TestConnectionResult};
use crate::modules::connections::dtos::{Connection, ConnectionDraft};
use crate::modules::connections::queries::list_connections::ListConnections;
use crate::modules::connections::queries::resume_connection::ResumeConnection;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

#[tauri::command(async)]
pub fn list_connections(state: State<'_, AppState>) -> Result<Vec<Connection>, AppError> {
    ListConnections { repo: state.connections.as_ref() }.execute()
}

/// Guarda la contraseña en el llavero: puede esperar a que el usuario responda a un aviso del sistema, así que va
/// en un hilo aparte.
#[tauri::command]
pub async fn save_connection(state: State<'_, AppState>, draft: ConnectionDraft) -> Result<Connection, AppError> {
    let (repo, secrets) = (state.connections.clone(), state.secrets.clone());
    let saved = blocking(move || SaveConnection { repo: repo.as_ref(), secrets: secrets.as_ref() }.execute(draft)).await?;
    // Con la conexión abierta, «Solo lectura» se aplica ya (reabriendo la sesión). Si no se puede, se cierra:
    // nunca se sigue trabajando con el ajuste anterior.
    if let Err(e) = (ApplyReadOnly { drivers: state.drivers.as_ref(), sessions: &state.sessions }).execute(&saved).await {
        state.sessions.remove(&saved.id).await;
        return Err(AppError::new(t!("app.savedButReadOnlyCouldntBe", message = e.message)));
    }
    Ok(saved)
}

/// Activa o desactiva «Solo lectura» (barra de estado). Con la conexión abierta, la reabre con el ajuste nuevo.
#[tauri::command]
pub async fn set_connection_read_only(state: State<'_, AppState>, id: String, read_only: bool) -> Result<Connection, AppError> {
    SetReadOnly { repo: state.connections.as_ref(), drivers: state.drivers.as_ref(), sessions: &state.sessions }.execute(&id, read_only).await
}

#[tauri::command]
pub async fn delete_connection(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.sessions.remove(&id).await;
    let (repo, secrets) = (state.connections.clone(), state.secrets.clone());
    blocking(move || DeleteConnection { repo: repo.as_ref(), secrets: secrets.as_ref() }.execute(&id)).await
}

#[tauri::command]
pub async fn test_connection(state: State<'_, AppState>, draft: ConnectionDraft) -> Result<TestConnectionResult, AppError> {
    TestConnection { repo: state.connections.as_ref(), secrets: state.secrets.as_ref(), drivers: state.drivers.as_ref() }
        .execute(draft)
        .await
}

#[tauri::command]
pub async fn connect(
    state: State<'_, AppState>,
    id: String,
    secrets: Option<HashMap<String, String>>,
    remember: Option<bool>,
) -> Result<Connection, AppError> {
    Connect {
        repo: state.connections.as_ref(),
        secrets: state.secrets.as_ref(),
        drivers: state.drivers.as_ref(),
        sessions: &state.sessions,
    }
    .execute(&id, secrets.unwrap_or_default(), remember.unwrap_or(false))
    .await
}

/// Tras recargar la ventana: si la sesión sigue abierta, la retoma sin pedir la contraseña.
#[tauri::command]
pub async fn resume_connection(state: State<'_, AppState>, id: String) -> Result<Option<Connection>, AppError> {
    ResumeConnection { repo: state.connections.as_ref(), sessions: &state.sessions }.execute(&id).await
}

#[tauri::command]
pub async fn disconnect(state: State<'_, AppState>, id: String) -> Result<(), AppError> {
    state.sessions.remove(&id).await;
    Ok(())
}
