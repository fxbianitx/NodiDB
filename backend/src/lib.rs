//! Backend de NodiDB. Estructura (ver docs/arquitectura/backend.md):
//! - `app/`       ≈ Providers: arranque, estado y registro de comandos.
//! - `commands/`  ≈ Controllers: `#[tauri::command]` finos, sin lógica.
//! - `modules/`   lógica por dominio (actions, queries, dtos, errores).
//! - `infrastructure/` adaptadores: SQLite local, llavero del sistema y, más adelante, drivers de BD y SSH.

mod app;
mod commands;
mod infrastructure;
mod modules;

#[cfg(test)]
mod tests;

/// `nodidb mcp`: puente stdio para clientes MCP (no abre ventanas). Devuelve el código de salida.
pub fn run_mcp_bridge() -> i32 {
    match app::agents::data_dir() {
        Some(dir) => infrastructure::mcp::bridge::run(&app::agents::settings_file(&dir)),
        None => 1,
    }
}

pub fn run() {
    if !app::startup::local_database_ready() {
        return;
    }
    app::build()
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar NodiDB");
}
