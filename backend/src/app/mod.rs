//! Arranque de la app: base de datos local, estado compartido y comandos que el frontend puede llamar con `invoke`.

pub mod agents;
#[cfg(target_os = "macos")]
pub mod menu;
pub mod quit;
pub mod startup;
mod state;

pub use state::AppState;

use tauri::{Builder, Manager, WindowEvent, Wry};

use crate::commands;
use crate::infrastructure::storage::{language_file, LocalDatabase};
use crate::modules::shared::i18n::set_language;

const LOCAL_DB_FILE: &str = "nodidb.db";
/// Huellas de servidores SSH aceptados la primera vez (el `~/.ssh/known_hosts` del usuario no se modifica).
const KNOWN_HOSTS_FILE: &str = "known_hosts";

pub fn build() -> Builder<Wry> {
    let builder = Builder::default();
    // Windows y Linux: un enlace nodidb:// abre otro proceso; este plugin (siempre el primero) le pasa el enlace
    // a la app ya abierta y trae su ventana al frente. En macOS lo hace el sistema.
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
    }));
    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        // Actualizaciones: el frontend busca, descarga e instala (firma verificada con la clave pública de
        // tauri.conf.json) y reinicia con el plugin de procesos.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            // Antes que nada: los errores del arranque y el menú ya salen en el idioma elegido.
            set_language(language_file::load(&data));
            #[cfg(target_os = "macos")]
            menu::apply(app.handle())?;
            let db = LocalDatabase::open(&data.join(LOCAL_DB_FILE))?;
            app.manage(AppState::new(db, data.join(KNOWN_HOSTS_FILE)));
            app.manage(agents::AgentHub::new(&data));
            app.manage(quit::UnsavedWindows::default());
            quit::guard(app.handle());
            agents::start_on_launch(app.handle());
            listen_links(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::Destroyed) {
                quit::on_window_destroyed(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::app::set_language,
            commands::app::set_unsaved_changes,
            commands::app::has_unsaved_changes,
            commands::query::has_running_queries,
            commands::agents::get_agent_settings,
            commands::agents::set_agent_settings,
            commands::agents::regenerate_agent_token,
            commands::agents::take_agent_requests,
            commands::agents::list_agent_clients,
            commands::agents::connect_agent_client,
            commands::agents::disconnect_agent_client,
            commands::connections::list_connections,
            commands::connections::save_connection,
            commands::connections::set_connection_read_only,
            commands::connections::delete_connection,
            commands::connections::test_connection,
            commands::connections::connect,
            commands::connections::resume_connection,
            commands::connections::disconnect,
            commands::explorer::list_databases,
            commands::explorer::list_schemas,
            commands::explorer::list_tables,
            commands::explorer::list_columns,
            commands::explorer::list_functions,
            commands::explorer::get_table_details,
            commands::explorer::get_table_ddl,
            commands::explorer::get_schema_relations,
            commands::query::run_query,
            commands::query::cancel_query,
            commands::query::estimate_query,
            commands::query::get_table_data,
            commands::query::count_table_rows,
            commands::editing::get_connection_access,
            commands::editing::get_table_access,
            commands::editing::update_rows,
            commands::export::export_data,
            commands::history::list_history,
            commands::history::add_history_entry,
            commands::history::delete_history_entry,
            commands::history::clear_history,
            commands::history::import_history,
            commands::saved_queries::list_saved_queries,
            commands::saved_queries::save_saved_query,
            commands::saved_queries::delete_saved_query,
            commands::saved_queries::import_saved_queries,
            commands::diagrams::list_saved_diagrams,
            commands::diagrams::get_saved_diagram,
            commands::diagrams::create_saved_diagram,
            commands::diagrams::update_saved_diagram,
            commands::diagrams::delete_saved_diagram,
            commands::diagrams::get_er_layout,
            commands::diagrams::save_er_layout,
            commands::diagrams::import_diagrams,
        ])
}

/// Enlaces `nodidb://`: el que abrió la app y los que lleguen después.
fn listen_links(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri_plugin_deep_link::DeepLinkExt;
    // En desarrollo y en Linux sin instalador, el esquema se registra al arrancar.
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let _ = app.deep_link().register_all();
    let handle = app.handle().clone();
    app.deep_link().on_open_url(move |event| {
        for url in event.urls() {
            agents::receive_link(&handle, url.as_str());
        }
    });
    if let Some(urls) = app.deep_link().get_current()? {
        for url in urls {
            agents::receive_link(app.handle(), url.as_str());
        }
    }
    Ok(())
}
