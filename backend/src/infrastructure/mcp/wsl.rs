//! Claude Code dentro de WSL (Windows). WSL es otra máquina virtual con su propia red: `127.0.0.1` de WSL no es el
//! de Windows, así que la entrada no usa HTTP sino el puente: WSL ejecuta `nodidb.exe mcp` (un programa de
//! Windows) y el puente habla con la app por el `127.0.0.1` de Windows. No depende del modo de red de WSL.
//!
//! La configuración se escribe en el `~/.claude.json` de la distribución por `\\wsl.localhost\<distro>\…`. Solo se
//! busca en distribuciones ya en marcha: preguntar por una apagada la arrancaría.

use std::path::PathBuf;
use std::process::Command;

use serde_json::{json, Value};

use super::clients::{Dirs, Server};

/// Carpeta de WSL; vacía (ruta relativa, que no se usa) si no hay ninguna en marcha.
pub fn home(d: &Dirs) -> PathBuf {
    d.wsl_home.clone().unwrap_or_default()
}

/// `$HOME` de la primera distribución en marcha (sin las de Docker Desktop), como ruta de Windows.
pub fn running_home() -> Option<PathBuf> {
    if !cfg!(windows) {
        return None;
    }
    let list = output(&["--list", "--running", "--quiet"])?;
    let distro = list.lines().map(str::trim).find(|d| !d.is_empty() && !d.starts_with("docker-desktop"))?.to_string();
    let home = output(&["--distribution", &distro, "--exec", "sh", "-c", "printf %s \"$HOME\""])?;
    unc(&distro, home.trim())
}

/// `\\wsl.localhost\<distro>` + la ruta de Linux.
fn unc(distro: &str, linux: &str) -> Option<PathBuf> {
    let rest = linux.strip_prefix('/')?;
    Some(PathBuf::from(format!(r"\\wsl.localhost\{distro}\{}", rest.replace('/', "\\"))))
}

fn output(args: &[&str]) -> Option<String> {
    let mut cmd = Command::new("wsl.exe");
    // Sin esto, `wsl --list` responde en UTF-16.
    cmd.args(args).env("WSL_UTF8", "1");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().ok().filter(|o| o.status.success())?;
    Some(String::from_utf8_lossy(&out.stdout).replace('\0', ""))
}

/// `C:\Program Files\NodiDB\nodidb.exe` → `/mnt/c/Program Files/NodiDB/nodidb.exe` (montaje por defecto de WSL).
pub fn linux_path(windows: &str) -> String {
    let path = windows.replace('\\', "/");
    match path.as_bytes() {
        [drive, b':', ..] if drive.is_ascii_alphabetic() => format!("/mnt/{}{}", (*drive as char).to_ascii_lowercase(), &path[2..]),
        _ => path,
    }
}

/// Entrada de Claude Code en WSL: el puente, con la ruta del ejecutable vista desde Linux.
pub fn bridge_entry(s: &Server) -> Value {
    json!({ "type": "stdio", "command": linux_path(s.executable), "args": ["mcp"] })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn traduce_rutas_de_windows_a_wsl() {
        assert_eq!(linux_path(r"C:\Program Files\NodiDB\nodidb.exe"), "/mnt/c/Program Files/NodiDB/nodidb.exe");
        assert_eq!(linux_path(r"D:\apps\nodidb.exe"), "/mnt/d/apps/nodidb.exe");
        assert_eq!(unc("Ubuntu", "/home/ana"), Some(PathBuf::from(r"\\wsl.localhost\Ubuntu\home\ana")));
        assert_eq!(unc("Ubuntu", "relativa"), None);
    }
}
