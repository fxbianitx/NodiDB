//! Comandos de la propia app (no tocan bases de datos).

use serde::Serialize;
use tauri::{Manager, State};

use crate::app::quit::UnsavedWindows;
use crate::infrastructure::storage::language_file;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{self, Lang};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub os: &'static str,
    pub arch: &'static str,
}

/// Nombre y versión del backend. Sirve para comprobar que React habla con Rust.
#[tauri::command(async)]
pub fn app_info(app: tauri::AppHandle) -> Result<AppInfo, AppError> {
    let pkg = app.package_info();
    Ok(AppInfo {
        name: pkg.name.clone(),
        version: pkg.version.to_string(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    })
}

/// Idioma de la interfaz (`es` o `en`): lo usan los avisos, los agentes de IA y el menú de macOS.
#[tauri::command(async)]
pub fn set_language(app: tauri::AppHandle, language: String) -> Result<(), AppError> {
    let lang = Lang::parse(&language);
    let changed = lang != i18n::language();
    i18n::set_language(lang);
    #[cfg(target_os = "macos")]
    if changed {
        crate::app::menu::apply(&app).map_err(|e| AppError::new(e.to_string()))?;
    }
    let data = app.path().app_data_dir().map_err(|e| AppError::new(e.to_string()))?;
    // Cada ventana lo manda al abrirse: solo se escribe si cambia lo guardado.
    if changed || language_file::load(&data) != lang {
        language_file::save(&data, lang)?;
    }
    Ok(())
}

/// Esta ventana tiene (o ya no) filas editadas sin guardar: se pregunta antes de salir de la app.
#[tauri::command]
pub fn set_unsaved_changes(window: tauri::Window, state: State<'_, UnsavedWindows>, unsaved: bool) -> Result<(), AppError> {
    state.set(window.label(), unsaved);
    Ok(())
}

/// ¿Alguna ventana tiene filas sin guardar? (antes de reiniciar para actualizar).
#[tauri::command]
pub fn has_unsaved_changes(state: State<'_, UnsavedWindows>) -> Result<bool, AppError> {
    Ok(state.any())
}
