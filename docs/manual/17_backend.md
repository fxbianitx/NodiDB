# 17 Backend (`backend/src/`)

React llama a un comando, el comando llama a su módulo y el módulo usa un driver o el almacenamiento.

| Módulo | Qué hace | Comandos |
|---|---|---|
| `connections` | Conexiones, contraseñas en el llavero y sesiones abiertas | `list_connections`, `save_connection`, `set_connection_read_only`, `delete_connection`, `test_connection`, `connect`, `resume_connection`, `disconnect` |
| `explorer` | Catálogo de la base | `list_databases`, `list_schemas`, `list_tables`, `list_columns`, `list_functions`, `get_table_details`, `get_table_ddl`, `get_schema_relations` |
| `query` | Ejecutar, cancelar, estimar y leer tablas; separa sentencias | `run_query`, `cancel_query`, `estimate_query`, `get_table_data`, `count_table_rows`, `has_running_queries` |
| `editing` | Permisos y guardado de filas | `get_connection_access`, `get_table_access`, `update_rows` |
| `export` | Escribir archivos por lotes | `export_data` |
| `agents` | Herramientas para IA, enlaces `nodidb://` y ajustes del servidor | `get_agent_settings`, `set_agent_settings`, `regenerate_agent_token`, `take_agent_requests`, `list_agent_clients`, `connect_agent_client`, `disconnect_agent_client` |
| `history` | Historial | `list_history`, `add_history_entry`, `delete_history_entry`, `clear_history`, `import_history` |
| `saved_queries` | Consultas guardadas | `list_saved_queries`, `save_saved_query`, `delete_saved_query`, `import_saved_queries` |
| `diagrams` | Diagramas y posiciones | `list_saved_diagrams`, `get_saved_diagram`, `create_saved_diagram`, `update_saved_diagram`, `delete_saved_diagram`, `get_er_layout`, `save_er_layout`, `import_diagrams` |
| `app` | Datos de la app, idioma y filas sin guardar de cada ventana | `app_info`, `set_language`, `set_unsaved_changes`, `has_unsaved_changes` |
| `shared` | Errores, mensajes, idiomas y puertos | — |

Son 52 comandos. Los tres `import_*` solo se usan una vez, para traer lo que versiones muy antiguas guardaban en el visor.

`infrastructure/` tiene lo que toca el exterior: `drivers/` (uno por motor), `ssh/`, `mcp/`, `credentials/` y `storage/`.

## Al arrancar

Si `nodidb.db` no se puede abrir, un aviso lo explica. Si está dañada, ofrece empezar de cero: el archivo dañado se guarda al
lado como `nodidb.db.damaged-<fecha>`, nunca se borra.

## Dónde se guardan los datos

Carpeta de la app: `~/Library/Application Support/dev.nodidb.app` en macOS, `%APPDATA%\dev.nodidb.app` en Windows y
`~/.local/share/dev.nodidb.app` en Linux.

| Qué | Dónde |
|---|---|
| Conexiones (sin contraseñas), historial, consultas y diagramas guardados | `nodidb.db` (SQLite) |
| Contraseñas | Llavero del sistema, servicio `dev.nodidb.app` |
| Ajustes del servidor de agentes, con su clave | `agents.json` |
| Huellas de servidores SSH | `known_hosts` |
| Idioma | `language` |
| Ajustes de la interfaz y pestañas abiertas | `localStorage` del visor |

Nada de esto sale del equipo.
