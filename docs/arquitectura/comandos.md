# 01 Contrato — Comandos frontend ↔ backend

La fuente de verdad, con argumentos y tipos TypeScript completos, es la sección
**"Contrato del backend"** de [frontend/src/app/README.md](../../frontend/src/app/README.md).
Los tipos se mantienen a mano en los dos lados (`dtos.rs` en Rust y `types/` en TypeScript).
Qué se puede hacer con cada uno, desde la interfaz: [docs/manual](../manual/README.md).

## Dónde vive cada comando en el backend

| Comando | Módulo Rust | Tipo |
|---|---|---|
| `app_info` | `app` | Query |
| `set_language` | `app` | Action |
| `set_unsaved_changes` | `app` | Action |
| `has_unsaved_changes` | `app` | Query |
| `has_running_queries` | `query` | Query |
| `list_connections` | `connections` | Query |
| `save_connection` | `connections` | Action |
| `set_connection_read_only` | `connections` | Action |
| `delete_connection` | `connections` | Action |
| `test_connection` | `connections` | Action |
| `connect` | `connections` | Action |
| `resume_connection` | `connections` | Query |
| `disconnect` | `connections` | Action |
| `list_databases` | `explorer` | Query |
| `list_schemas` | `explorer` | Query |
| `list_tables` | `explorer` | Query |
| `list_columns` | `explorer` | Query |
| `list_functions` | `explorer` | Query |
| `get_table_details` | `explorer` | Query |
| `get_table_ddl` | `explorer` | Query |
| `run_query` | `query` | Action |
| `cancel_query` | `query` | Action |
| `estimate_query` | `query` | Query |
| `get_table_data` | `query` | Query |
| `count_table_rows` | `query` | Query |
| `export_data` | `export` | Action |
| `get_agent_settings` | `agents` | Query |
| `set_agent_settings` | `agents` | Action |
| `regenerate_agent_token` | `agents` | Action |
| `take_agent_requests` | `agents` | Query |
| `list_agent_clients` | `agents` | Query |
| `connect_agent_client` | `agents` | Action |
| `disconnect_agent_client` | `agents` | Action |
| `get_schema_relations` | `explorer` | Query |
| `get_connection_access` | `editing` | Query |
| `get_table_access` | `editing` | Query |
| `update_rows` | `editing` | Action |

## Estimar el plan (`estimate_query`)

`{ connectionId, database?, sql }` → `{ scannedRows, fullScans: [{ table, rows }] } | null`.
Ejecuta `EXPLAIN` (sin ANALYZE, nunca la consulta) con un límite de 3 s. `fullScans` son las tablas que el plan
recorre enteras sin índice; `scannedRows` su suma. PostgreSQL usa `pg_class.reltuples` (si no, las filas del plan);
MySQL, `rows_examined_per_scan` de `EXPLAIN FORMAT=JSON`. SQLite y motores sin plan devuelven `null`.

## Exportar (`export_data`)

`{ request: { connectionId, exportId, database, sql, format, path, options: { header, table } } }` →
`{ rows, bytes, path, durationMs }`.

- `format`: `csv`, `tsv`, `json`, `sql` (INSERT), `markdown` o `xlsx`. `path` sale del diálogo de guardar.
- Vuelve a ejecutar `sql` (UNA sentencia) y escribe **todas** las filas por lotes de 1000, sin límite ni tiempo
  máximo, en una transacción de **solo lectura** (no repite un `INSERT … RETURNING`).
- Progreso: evento `export-progress` `{ exportId, rows }`. Cancelar: `cancel_query` con `runId = exportId`.
  Si falla o se cancela, se borra el archivo a medias.
- Para exportar una tabla con sus filtros, `get_table_data` devuelve `exportStatement` (la consulta sin paginar).

- `set_connection_read_only({ id, readOnly })` → `Connection`. Cambia «Solo lectura» desde la barra de estado. Si la
  conexión está abierta, la reabre con el ajuste nuevo (misma configuración y secretos, sin pedirlos otra vez) y solo
  entonces lo guarda; si no se puede reabrir, no cambia nada. `save_connection` hace lo mismo al guardar el formulario
  (si no puede reabrirla, la cierra y avisa).

## Permisos y edición de filas (`editing`)

- `get_connection_access({ connectionId, database? })` → `{ writable, reason?, user? }`. `reason`:
  `read_only_setting` (ajuste de la conexión), `replica` (hot standby), `read_only_server`
  (`transaction_read_only` en PostgreSQL, `@@global.read_only` en MySQL, base `READ_ONLY` en SQL Server) o
  `read_only_file` (SQLite).
- `get_table_access({ connectionId, database, schema, table })` →
  `{ editable, reason?, keyColumns, readOnlyColumns, columns: [{ name, input, nullable, options?, insertable, hasDefault }], canInsert, canDelete }`.
  Además de los de la conexión: `not_a_table` (vistas…), `no_primary_key`, `unsupported_key` (clave binaria o array)
  y `no_privileges` (sin UPDATE en ninguna columna: `has_column_privilege` en PostgreSQL, `COLUMNS.PRIVILEGES` en
  MySQL, `HAS_PERMS_BY_NAME` en SQL Server). `readOnlyColumns`: generadas, binarias, arrays y sin permiso.
  `columns` dice el editor de cada celda: `input` (`text`, `number`, `boolean`, `enum`, `date`, `time`, `date_time`,
  `date_time_tz`, `json`), si admite NULL y, para `enum`/`boolean`, los valores (ENUM de MySQL, `CHECK … IN (…)`
  de cualquier motor, tipos enum de PostgreSQL). `canInsert`/`canDelete`: permisos INSERT y DELETE (mismas
  condiciones de conexión, tabla y clave; no exigen UPDATE). `insertable`: se puede dar al añadir una fila (no
  generada; en SQL Server, no IDENTITY). `hasDefault`: si se omite, la base pone el valor (DEFAULT, autoincremento…).
- `update_rows({ connectionId, request: { database, schema, table, rows: [{ key, original, changes }], inserts?: [{ values }], deletes?: [{ key }], dryRun? } })` →
  `{ statements, rows: [{ columns, row }], inserted, deleted, durationMs }`. Se ejecuta en este orden: borrar (por la
  clave; si la fila ya no existe, `ROW_NOT_FOUND`), editar y añadir (`values`: solo las columnas rellenadas, texto o
  `null`; las demás toman su valor por defecto). `key` y `original` llevan los valores tal como los dio
  `get_table_data`; `changes`, texto o `null`. Todas las filas en **una transacción** (todas o ninguna): por cada una
  bloquea la fila por su clave (`FOR UPDATE`; `UPDLOCK, HOLDLOCK` en SQL Server; en SQLite, `BEGIN IMMEDIATE`),
  compara `original` con lo que hay (convertido igual que en la tabla), escribe y devuelve la fila como quedó.
  Errores propios: `READ_ONLY`, `VALIDATION`, `CONFLICT` (la fila cambió), `ROW_NOT_FOUND`, `ROW_NOT_UNIQUE`; los del
  motor llegan con su `db`. Si falla algo, el error trae `row`: su posición en `rows`, luego `inserts`, luego `deletes`
  (una sola numeración). `dryRun` solo devuelve las
  sentencias (confirmación en producción e historial).

## Agentes de IA (`*_agent_*`)

- `get_agent_settings` → `{ enabled, running, port, url, token, heavyQueryRows, executable, error }`.
- `set_agent_settings({ enabled?, port?, heavyQueryRows? })` → lo mismo; guarda `agents.json` (carpeta de datos)
  y arranca, reinicia o para el servidor MCP. Al activar sin clave se genera una.
- `regenerate_agent_token()` → lo mismo con clave nueva.
- `take_agent_requests()` → `AgentRequest[]` y vacía la cola. Tipos: `{ kind: 'table', connectionId, database?,
  schema, table, filters: [{ column, operator, value, value2? }], where? }`, `{ kind: 'query', connectionId, database?, sql }`
  y `{ kind: 'notice', message }`. El evento `agent-open` (sin datos) avisa de que hay peticiones; las recoge la
  ventana `main` y las reparte (ver `modules/agents/utils/agentRouter.ts`).

- `list_agent_clients()` → `[{ id, name, hint, installed, connected, outdated, configPath }]` (claude-code,
  claude-desktop, cursor, vscode). `connect_agent_client({ id })` / `disconnect_agent_client({ id })` añaden o quitan
  la entrada `nodidb` de su archivo y devuelven la lista actualizada.

Servidor MCP: `POST http://127.0.0.1:<port>/mcp` con `Authorization: Bearer <token>`; herramientas en
[docs/agentes_ia.md](../agentes_ia.md).

## Comandos de la base local

Guardan en `nodidb.db`, el SQLite de la app (en el navegador, en `localStorage`):

- Historial: `list_history`, `add_history_entry`, `delete_history_entry`, `clear_history`.
- Consultas guardadas: `list_saved_queries`, `save_saved_query`, `delete_saved_query`.
- Diagramas: `list_saved_diagrams`, `get_saved_diagram`, `create_saved_diagram`, `update_saved_diagram`,
  `delete_saved_diagram`, `get_er_layout`, `save_er_layout`.
- `import_history({ entries })`, `import_saved_queries({ queries })` e `import_diagrams({ saved, layouts })`: traen una sola vez lo que las
  primeras versiones guardaban en `localStorage`, y devuelven cuántos importaron.

`app_info()` → `{ name, version, os, arch }`: se ve en Ajustes › Acerca de.
