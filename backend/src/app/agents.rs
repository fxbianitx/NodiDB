//! Agentes de IA en la app: arranca y para el servidor MCP según los ajustes, implementa los puertos de las
//! herramientas (sesiones y ventana) y recibe los enlaces `nodidb://`.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

use super::AppState;
use crate::infrastructure::mcp::clients::{self, ClientState, Dirs, Server};
use crate::infrastructure::mcp::http::{self, McpHttpServer};
use crate::infrastructure::mcp::protocol::ToolHost;
use crate::modules::agents::dtos::OpenRequest;
use crate::modules::agents::links::{parse_link, to_request};
use crate::modules::agents::ports::{AgentUi, SessionSource};
use crate::modules::agents::settings::{AgentSettings, SETTINGS_FILE};
use crate::modules::agents::tools::{self, AgentTools};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;
use crate::modules::shared::i18n::{t, tr};

/// Mismo valor que `identifier` en tauri.conf.json: nombre de la carpeta de datos.
const IDENTIFIER: &str = "dev.nodidb.app";
/// Evento para la interfaz: hay peticiones nuevas (se recogen con `take_agent_requests`).
const OPEN_EVENT: &str = "agent-open";

/// Carpeta de datos sin Tauri (para el puente `nodidb mcp`, que no arranca la app). Igual que `app_data_dir()`.
pub fn data_dir() -> Option<PathBuf> {
    let env = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    let base = if cfg!(target_os = "macos") {
        env("HOME").map(|h| h.join("Library/Application Support"))
    } else if cfg!(windows) {
        env("APPDATA")
    } else {
        env("XDG_DATA_HOME").or_else(|| env("HOME").map(|h| h.join(".local/share")))
    };
    base.map(|b| b.join(IDENTIFIER))
}

pub fn settings_file(data: &Path) -> PathBuf {
    data.join(SETTINGS_FILE)
}

/// Estado de los agentes (Tauri lo guarda con `manage`).
pub struct AgentHub {
    settings_path: PathBuf,
    server: tokio::sync::Mutex<Option<McpHttpServer>>,
    last_error: Mutex<Option<String>>,
    /// Peticiones para la interfaz que aún no ha recogido (p. ej. un enlace que abrió la app antes de que cargara).
    inbox: Mutex<Vec<OpenRequest>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub url: String,
    pub token: String,
    pub heavy_query_rows: f64,
    /// Ejecutable de NodiDB, para el puente `nodidb mcp`.
    pub executable: String,
    pub error: Option<String>,
}

impl AgentHub {
    pub fn new(data: &Path) -> Self {
        Self { settings_path: settings_file(data), server: Default::default(), last_error: Mutex::new(None), inbox: Mutex::new(Vec::new()) }
    }

    pub fn settings(&self) -> AgentSettings {
        AgentSettings::load(&self.settings_path)
    }

    /// Guarda los ajustes y arranca, reinicia o para el servidor según corresponda.
    pub async fn apply(&self, app: &AppHandle, mut settings: AgentSettings) -> Result<AgentStatus, AppError> {
        if settings.enabled {
            settings.ensure_token();
        }
        settings.save(&self.settings_path)?;
        let mut server = self.server.lock().await;
        if let Some(old) = server.take() {
            old.stop().await;
        }
        *self.last_error.lock().unwrap() = None;
        if settings.enabled {
            let host = Arc::new(AppHost { app: app.clone(), heavy_rows: settings.heavy_query_rows });
            match http::start(host, settings.port, settings.token.clone()).await {
                Ok(s) => *server = Some(s),
                Err(e) => *self.last_error.lock().unwrap() = Some(e.message),
            }
        }
        drop(server);
        let status = self.status().await;
        // Clave o puerto nuevos: las IAs ya conectadas se actualizan solas.
        if status.running {
            if let Some(dirs) = Dirs::system() {
                let failed = clients::refresh_connected(&dirs, &server_of(&status));
                if !failed.is_empty() {
                    *self.last_error.lock().unwrap() = Some(tr!("app.couldntUpdate", failed = failed.join("; ")));
                    return Ok(self.status().await);
                }
            }
        }
        Ok(status)
    }

    /// IAs conocidas: si están instaladas y si ya tienen NodiDB.
    pub async fn clients(&self) -> Vec<ClientState> {
        let status = self.status().await;
        let Some(dirs) = Dirs::system() else { return Vec::new() };
        clients::CLIENTS.iter().filter(|c| c.supported()).map(|c| c.state(&dirs, &server_of(&status))).collect()
    }

    pub async fn connect_client(&self, id: &str) -> Result<Vec<ClientState>, AppError> {
        let status = self.status().await;
        if !status.enabled || status.token.is_empty() {
            return Err(AppError::new(t!("app.turnOnAllowAiAgentsFirst")).with_code("VALIDATION"));
        }
        let dirs = Dirs::system().ok_or_else(|| AppError::new(t!("app.couldntFindTheUserFolder")))?;
        clients::find(id)?.connect(&dirs, &server_of(&status))?;
        Ok(self.clients().await)
    }

    pub async fn disconnect_client(&self, id: &str) -> Result<Vec<ClientState>, AppError> {
        let dirs = Dirs::system().ok_or_else(|| AppError::new(t!("app.couldntFindTheUserFolder")))?;
        clients::find(id)?.disconnect(&dirs)?;
        Ok(self.clients().await)
    }

    pub async fn status(&self) -> AgentStatus {
        let s = self.settings();
        let running = self.server.lock().await.as_ref().map(|server| server.port);
        let port = running.unwrap_or(s.port);
        AgentStatus {
            enabled: s.enabled,
            running: running.is_some(),
            port,
            url: format!("http://127.0.0.1:{port}{}", http::PATH),
            token: s.token,
            heavy_query_rows: s.heavy_query_rows,
            executable: std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default(),
            error: self.last_error.lock().unwrap().clone(),
        }
    }

    pub fn take_requests(&self) -> Vec<OpenRequest> {
        std::mem::take(&mut *self.inbox.lock().unwrap())
    }

    fn push(&self, app: &AppHandle, request: OpenRequest) -> Result<(), AppError> {
        if app.webview_windows().is_empty() {
            return Err(AppError::new(t!("app.noNodiDBWindowIsOpen")).with_code("NO_WINDOW"));
        }
        self.inbox.lock().unwrap().push(request);
        app.emit(OPEN_EVENT, ()).map_err(|e| AppError::new(e.to_string()))
    }
}

fn server_of(s: &AgentStatus) -> Server<'_> {
    Server { url: &s.url, token: &s.token, executable: &s.executable }
}

/// Arranca el servidor si estaba activado (al abrir la app).
pub fn start_on_launch(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let hub = app.state::<AgentHub>();
        let settings = hub.settings();
        if settings.enabled {
            let _ = hub.apply(&app, settings).await;
        }
    });
}

/// Enlace `nodidb://` recibido (al abrir la app con él o con la app ya abierta).
pub fn receive_link(app: &AppHandle, url: &str) {
    let state = app.state::<AppState>();
    let request = parse_link(url)
        .and_then(|link| to_request(link, state.connections.as_ref()))
        .unwrap_or_else(|e| OpenRequest::Notice { message: e.message });
    let _ = app.state::<AgentHub>().push(app, request);
}

#[async_trait]
impl SessionSource for AppState {
    async fn session(&self, connection_id: &str) -> Result<Arc<dyn DbSession>, AppError> {
        AppState::session(self, connection_id).await
    }
}

struct WindowUi<'a> {
    app: &'a AppHandle,
}

impl AgentUi for WindowUi<'_> {
    fn open(&self, request: OpenRequest) -> Result<(), AppError> {
        self.app.state::<AgentHub>().push(self.app, request)
    }
}

struct AppHost {
    app: AppHandle,
    heavy_rows: f64,
}

#[async_trait]
impl ToolHost for AppHost {
    fn tools(&self) -> Value {
        tools::catalog()
    }

    async fn call(&self, name: &str, args: Value) -> Result<Value, AppError> {
        let state = self.app.state::<AppState>();
        let ui = WindowUi { app: &self.app };
        AgentTools { connections: state.connections.as_ref(), sessions: state.inner(), ui: &ui, heavy_rows: self.heavy_rows }
            .call(name, &args)
            .await
    }
}
