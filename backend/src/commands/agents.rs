//! Ajustes de agentes de IA (servidor MCP) y peticiones de abrir tablas o consultas para la interfaz.

use tauri::{AppHandle, State};

use crate::app::agents::{AgentHub, AgentStatus};
use crate::infrastructure::mcp::clients::ClientState;
use crate::modules::agents::dtos::OpenRequest;
use crate::modules::agents::settings::new_token;
use crate::modules::shared::errors::AppError;

#[tauri::command]
pub async fn get_agent_settings(hub: State<'_, AgentHub>) -> Result<AgentStatus, AppError> {
    Ok(hub.status().await)
}

/// Los campos que no llegan se quedan como estaban.
#[tauri::command]
pub async fn set_agent_settings(
    app: AppHandle,
    hub: State<'_, AgentHub>,
    enabled: Option<bool>,
    port: Option<u16>,
    heavy_query_rows: Option<f64>,
) -> Result<AgentStatus, AppError> {
    let mut s = hub.settings();
    if let Some(v) = enabled {
        s.enabled = v;
    }
    if let Some(p) = port.filter(|p| *p >= 1024) {
        s.port = p;
    }
    if let Some(n) = heavy_query_rows.filter(|n| n.is_finite() && *n > 0.0) {
        s.heavy_query_rows = n;
    }
    hub.apply(&app, s).await
}

/// Clave nueva: los agentes configurados con la anterior dejan de entrar.
#[tauri::command]
pub async fn regenerate_agent_token(app: AppHandle, hub: State<'_, AgentHub>) -> Result<AgentStatus, AppError> {
    let mut s = hub.settings();
    s.token = new_token();
    hub.apply(&app, s).await
}

#[tauri::command]
pub fn take_agent_requests(hub: State<'_, AgentHub>) -> Vec<OpenRequest> {
    hub.take_requests()
}

/// IAs instaladas (Claude Code, Claude Desktop, Cursor, VS Code) y si ya tienen NodiDB.
#[tauri::command]
pub async fn list_agent_clients(hub: State<'_, AgentHub>) -> Result<Vec<ClientState>, AppError> {
    Ok(hub.clients().await)
}

/// Añade NodiDB a la configuración de esa IA (solo la entrada `nodidb`).
#[tauri::command]
pub async fn connect_agent_client(hub: State<'_, AgentHub>, id: String) -> Result<Vec<ClientState>, AppError> {
    hub.connect_client(&id).await
}

#[tauri::command]
pub async fn disconnect_agent_client(hub: State<'_, AgentHub>, id: String) -> Result<Vec<ClientState>, AppError> {
    hub.disconnect_client(&id).await
}
