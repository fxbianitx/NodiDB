/**
 * Comandos que ya implementa el backend en Rust. Dentro de la app de escritorio (Tauri) van a Rust;
 * el resto sigue resolviéndose con mocks. Al terminar un comando en `backend/`, añádelo aquí.
 *
 * Si Rust responde `NO_DRIVER` (motor sin driver todavía), el error llega tal cual: los motores sin driver se
 * marcan `comingSoon` en su definición y no se pueden conectar.
 */
export const NATIVE_COMMANDS: ReadonlySet<string> = new Set([
  'app_info',
  'set_language',
  // Filas editadas sin guardar: se pregunta antes de salir o de reiniciar para actualizar.
  'set_unsaved_changes',
  'has_unsaved_changes',
  'has_running_queries',
  // Conexiones: SQLite local + llavero del sistema.
  'list_connections',
  'save_connection',
  'set_connection_read_only',
  'delete_connection',
  'test_connection',
  'connect',
  'resume_connection',
  'disconnect',
  // Explorador, editor SQL y visor de tablas (drivers: PostgreSQL).
  'list_databases',
  'list_schemas',
  'list_tables',
  'list_columns',
  'list_functions',
  'get_table_details',
  'get_table_ddl',
  'get_schema_relations',
  'run_query',
  'cancel_query',
  // Plan estimado (EXPLAIN) para avisar de consultas pesadas.
  'estimate_query',
  'get_table_data',
  'count_table_rows',
  // Permisos reales de escritura (barra de estado, visor) y edición de filas (solo desde la app).
  'get_connection_access',
  'get_table_access',
  'update_rows',
  // Exportar el resultado completo a archivo (por lotes, con progreso y cancelación).
  'export_data',
  // Agentes de IA: servidor MCP local y peticiones de abrir tablas o consultas (también enlaces nodidb://).
  'get_agent_settings',
  'set_agent_settings',
  'regenerate_agent_token',
  'take_agent_requests',
  'list_agent_clients',
  'connect_agent_client',
  'disconnect_agent_client',
  // Historial y consultas guardadas: base local (SQLite).
  'list_history',
  'add_history_entry',
  'delete_history_entry',
  'clear_history',
  'import_history',
  'list_saved_queries',
  'save_saved_query',
  'delete_saved_query',
  'import_saved_queries',
  // Diagramas ER: guardados y posiciones por esquema, en la base local.
  'list_saved_diagrams',
  'get_saved_diagram',
  'create_saved_diagram',
  'update_saved_diagram',
  'delete_saved_diagram',
  'get_er_layout',
  'save_er_layout',
  'import_diagrams',
])

/** Código de error de Rust cuando el motor de la conexión aún no tiene driver. */
export const NO_DRIVER = 'NO_DRIVER'
