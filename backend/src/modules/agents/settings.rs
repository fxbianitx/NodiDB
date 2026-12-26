//! Ajustes del servidor MCP (`agents.json` en la carpeta de datos de la app). Los lee también el puente
//! `nodidb mcp` (otro proceso), por eso van en un archivo y no en la base local.

use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub const SETTINGS_FILE: &str = "agents.json";
pub const DEFAULT_PORT: u16 = 47615;
pub const DEFAULT_HEAVY_ROWS: f64 = 1_000_000.0;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_port")]
    pub port: u16,
    /// Clave que el agente manda en `Authorization: Bearer …`. Se genera al activar.
    #[serde(default)]
    pub token: String,
    /// En producción y preproducción, consultas que el plan estima por encima de esto se rechazan.
    #[serde(default = "default_heavy")]
    pub heavy_query_rows: f64,
}

fn default_port() -> u16 {
    DEFAULT_PORT
}

fn default_heavy() -> f64 {
    DEFAULT_HEAVY_ROWS
}

impl Default for AgentSettings {
    fn default() -> Self {
        Self { enabled: false, port: DEFAULT_PORT, token: String::new(), heavy_query_rows: DEFAULT_HEAVY_ROWS }
    }
}

/// Clave nueva: 64 caracteres hexadecimales aleatorios.
pub fn new_token() -> String {
    format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())
}

impl AgentSettings {
    /// Sin archivo (o ilegible): ajustes por defecto, desactivado.
    pub fn load(path: &Path) -> Self {
        std::fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
    }

    /// Guarda con permisos solo para el usuario (lleva la clave).
    pub fn save(&self, path: &Path) -> Result<(), AppError> {
        let io = |e: std::io::Error| AppError::new(t!("agents.couldntSaveTheAgentSettings", e = e));
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(io)?;
        }
        let json = serde_json::to_string_pretty(self).map_err(|e| AppError::new(e.to_string()))?;
        std::fs::write(path, json).map_err(io)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600)).map_err(io)?;
        }
        Ok(())
    }

    /// Al activar sin clave, se crea una.
    pub fn ensure_token(&mut self) {
        if self.token.is_empty() {
            self.token = new_token();
        }
    }
}
