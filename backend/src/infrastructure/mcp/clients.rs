//! Registrar NodiDB en las IAs del usuario con un clic: cada cliente MCP es una estrategia (dónde está su archivo de
//! configuración y qué forma tiene la entrada). Solo se toca la entrada `nodidb`; el resto del archivo se conserva
//! (mismo orden de claves) y antes de la primera modificación se guarda una copia `.nodidb.bak`.

use std::path::PathBuf;

use serde::Serialize;
use serde_json::{json, Map, Value};

use super::config_file::{read, write};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr};

/// Nombre de la entrada en la configuración de cada cliente.
pub const ENTRY: &str = "nodidb";

/// Lo que necesita una entrada: el servidor HTTP con su clave o el puente `nodidb mcp`.
pub struct Server<'a> {
    pub url: &'a str,
    pub token: &'a str,
    pub executable: &'a str,
}

/// Carpetas base del sistema (inyectables en los tests).
pub struct Dirs {
    pub home: PathBuf,
    /// macOS: ~/Library/Application Support · Windows: %APPDATA% · Linux: ~/.config
    pub config: PathBuf,
    /// Windows: `$HOME` de la distribución de WSL en marcha (`\wsl.localhost\…`), si hay una.
    pub wsl_home: Option<PathBuf>,
}

impl Dirs {
    pub fn system() -> Option<Self> {
        let env = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
        let home = env("HOME").or_else(|| env("USERPROFILE"))?;
        let config = if cfg!(target_os = "macos") {
            home.join("Library/Application Support")
        } else if cfg!(windows) {
            env("APPDATA")?
        } else {
            env("XDG_CONFIG_HOME").unwrap_or_else(|| home.join(".config"))
        };
        Some(Self { home, config, wsl_home: super::wsl::running_home() })
    }
}

/// Un cliente MCP conocido.
pub struct Client {
    pub id: &'static str,
    pub name: &'static str,
    /// Qué hacer tras conectar para que el cliente lo vea.
    pub hint: fn() -> String,
    /// Carpeta cuya existencia indica que el cliente está instalado.
    installed: fn(&Dirs) -> PathBuf,
    file: fn(&Dirs) -> PathBuf,
    /// Clave del objeto que agrupa los servidores (`mcpServers`, `servers`…).
    group: &'static str,
    entry: fn(&Server) -> Value,
}

fn http_entry(s: &Server) -> Value {
    json!({ "type": "http", "url": s.url, "headers": { "Authorization": format!("Bearer {}", s.token) } })
}

/// Cursor no usa `type`: le basta la URL.
fn url_entry(s: &Server) -> Value {
    json!({ "url": s.url, "headers": { "Authorization": format!("Bearer {}", s.token) } })
}

/// Clientes que solo lanzan procesos: el puente lee la clave él solo de `agents.json`.
fn bridge_entry(s: &Server) -> Value {
    json!({ "command": s.executable, "args": ["mcp"] })
}

pub const CLIENTS: [Client; 5] = [
    Client {
        id: "claude-code",
        name: "Claude Code",
        hint: || tr!("agents.alsoTheCodeTabOfThe"),
        installed: |d| d.home.join(".claude"),
        file: |d| d.home.join(".claude.json"),
        group: "mcpServers",
        entry: http_entry,
    },
    Client {
        id: "claude-desktop",
        name: "Claude Desktop",
        hint: || tr!("agents.quitClaudeCompletelyAndOpenIt"),
        installed: |d| d.config.join("Claude"),
        file: |d| d.config.join("Claude").join("claude_desktop_config.json"),
        group: "mcpServers",
        entry: bridge_entry,
    },
    Client {
        id: "cursor",
        name: "Cursor",
        hint: || tr!("agents.reloadCursorOrEnableNodiDBIn"),
        installed: |d| d.home.join(".cursor"),
        file: |d| d.home.join(".cursor").join("mcp.json"),
        group: "mcpServers",
        entry: url_entry,
    },
    Client {
        id: "vscode",
        name: "VS Code",
        hint: || tr!("agents.reloadTheVsCodeWindowCopilot"),
        installed: |d| d.config.join("Code").join("User"),
        file: |d| d.config.join("Code").join("User").join("mcp.json"),
        group: "servers",
        entry: http_entry,
    },
    Client {
        id: "claude-code-wsl",
        name: "Claude Code (WSL)",
        hint: || tr!("agents.claudeCodeInsideWslUbuntuKeep"),
        installed: |d| super::wsl::home(d).join(".claude"),
        file: |d| super::wsl::home(d).join(".claude.json"),
        group: "mcpServers",
        entry: super::wsl::bridge_entry,
    },
];

pub fn find(id: &str) -> Result<&'static Client, AppError> {
    CLIENTS.iter().filter(|c| c.supported()).find(|c| c.id == id).ok_or_else(|| AppError::new(t!("agents.unknownClient", id = id)).with_code("VALIDATION"))
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientState {
    pub id: String,
    pub name: String,
    pub hint: String,
    pub installed: bool,
    pub connected: bool,
    /// Conectado, pero con otra clave o puerto (se arregla volviendo a conectar).
    pub outdated: bool,
    pub config_path: String,
}

impl Client {
    pub fn path(&self, dirs: &Dirs) -> PathBuf {
        (self.file)(dirs)
    }

    /// WSL solo existe en Windows.
    pub fn supported(&self) -> bool {
        !self.id.ends_with("-wsl") || cfg!(windows)
    }

    /// Ruta del archivo, solo si se puede usar (WSL apagado: no hay carpeta).
    fn usable_path(&self, dirs: &Dirs) -> Result<PathBuf, AppError> {
        let path = self.path(dirs);
        let off = || AppError::new(t!("agents.noWslDistributionIsRunningOpen"));
        path.is_absolute().then_some(path).ok_or_else(|| off().with_code("VALIDATION"))
    }

    pub fn state(&self, dirs: &Dirs, server: &Server) -> ClientState {
        let path = self.path(dirs);
        let usable = path.is_absolute();
        let current = usable.then(|| read(&path).ok()).flatten().and_then(|m| m.get(self.group).and_then(|g| g.get(ENTRY)).cloned());
        ClientState {
            id: self.id.into(),
            name: self.name.into(),
            hint: (self.hint)(),
            installed: usable && ((self.installed)(dirs).exists() || path.exists()),
            connected: current.is_some(),
            outdated: current.as_ref().is_some_and(|c| *c != (self.entry)(server)),
            config_path: path.display().to_string(),
        }
    }

    /// Añade o actualiza la entrada `nodidb`.
    pub fn connect(&self, dirs: &Dirs, server: &Server) -> Result<(), AppError> {
        let path = self.usable_path(dirs)?;
        let mut data = read(&path)?;
        let group = data.entry(self.group).or_insert_with(|| Value::Object(Map::new()));
        let Value::Object(servers) = group else {
            return Err(AppError::new(t!("agents.inIsntAnObjectItWas", group = self.group, path = path.display())).with_code("CLIENT_CONFIG"));
        };
        servers.insert(ENTRY.into(), (self.entry)(server));
        write(&path, &data)
    }

    /// Quita la entrada `nodidb` (el resto se queda).
    pub fn disconnect(&self, dirs: &Dirs) -> Result<(), AppError> {
        let path = self.usable_path(dirs)?;
        let mut data = read(&path)?;
        let removed = data.get_mut(self.group).and_then(Value::as_object_mut).and_then(|g| g.remove(ENTRY)).is_some();
        if removed { write(&path, &data) } else { Ok(()) }
    }
}

/// Tras cambiar la clave o el puerto: actualiza los clientes que ya tenían NodiDB. Devuelve los que fallaron.
pub fn refresh_connected(dirs: &Dirs, server: &Server) -> Vec<String> {
    CLIENTS
        .iter()
        .filter(|c| c.supported() && c.state(dirs, server).outdated)
        .filter_map(|c| c.connect(dirs, server).err().map(|e| format!("{}: {}", c.name, e.message)))
        .collect()
}
