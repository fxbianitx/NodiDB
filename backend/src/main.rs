// Sin consola extra en Windows en release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `nodidb mcp`: puente para agentes de IA (Claude Desktop, Cursor…), sin abrir la app.
    if std::env::args().nth(1).as_deref() == Some("mcp") {
        std::process::exit(nodidb_lib::run_mcp_bridge());
    }
    nodidb_lib::run()
}
