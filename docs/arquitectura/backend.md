# 02 Arquitectura — Backend Rust + Tauri (backend/)

## Qué es Tauri aquí

Tauri es el **framework** de la app de escritorio. Une el frontend (React, servido por el webview del sistema)
con un backend en Rust dentro de **un solo ejecutable**. No hay servidor HTTP: React llama a funciones de Rust
con `invoke("comando", args)`.

## Principio: hexagonal híbrida (igual que NodiFade)

| NodiFade (Laravel) | NodiDB (Rust/Tauri) |
|---|---|
| Route + Controller | `#[tauri::command]` en `commands/` (fino, sin lógica) |
| FormRequest | Struct de entrada con `Deserialize` + validación |
| DTO | Structs en `modules/<x>/dtos.rs` |
| Action | `modules/<x>/actions/*.rs` (struct con `execute`) |
| Query | `modules/<x>/queries/*.rs` (solo lectura) |
| Support (enums, objetos de valor) | `modules/<x>/support.rs` |
| Exceptions | `modules/<x>/errors.rs` con `thiserror` |
| Resource | Struct de salida con `Serialize` |
| Ports → Adapters | `shared/ports/` → `infrastructure/` |
| Providers | `app/` (estado y registro de comandos) |

No aplica: multitenancy, `ActorContext` ni jobs.

## Flujo

```
React invoke("run_query", args)
  → commands/query.rs            (deserializa, llama a la Action, mapea errores)
  → modules/query/mod.rs
  → shared/ports/db_driver.rs    (traits DbDriver y DbSession: no saben qué motor es)
  → infrastructure/drivers/<motor>/
  → QueryResultDto (Serialize) → JSON → React
```

## Estructura

```
backend/
├── Cargo.toml
├── tauri.conf.json
├── capabilities/            permisos de Tauri 2
├── messages/                textos de los mensajes por idioma (los comparte React)
├── icons/
└── src/
    ├── main.rs
    ├── lib.rs
    ├── app/                 ≈ Providers: AppState, registro de comandos, plugins
    ├── commands/            ≈ Controllers (finos): uno por módulo, más app.rs
    ├── modules/
    │   ├── connections/     actions/ (save, delete, test, connect, read_only…), queries/, sessions.rs, dtos.rs
    │   ├── explorer/        catálogo (bases, esquemas, tablas, columnas, funciones, DDL, relaciones)
    │   ├── query/           ejecutar y cancelar, split.rs (separar sentencias), ordering.rs, runs.rs
    │   ├── editing/         permisos y guardado de filas
    │   ├── export/          formats/ (csv, tsv, json, sql, markdown, xlsx)
    │   ├── agents/          herramientas para IA, enlaces nodidb:// y ajustes del servidor
    │   ├── history/ · saved_queries/ · diagrams/
    │   └── shared/          errors.rs, db_message.rs, i18n.rs, ports/
    └── infrastructure/
        ├── drivers/         una carpeta por motor; tunneled.rs aplica el túnel SSH a todos
        ├── credentials/     keyring_store.rs
        ├── storage/         database.rs (SQLite local + migraciones) y un repositorio por tipo de dato
        ├── mcp/             servidor MCP, puente stdio y registro de clientes
        └── ssh/             túnel SSH (tunnel.rs, auth.rs, host_keys.rs)
```

## Port central

`modules/shared/ports/db_driver.rs` tiene dos traits:

- `DbDriver`: `test` (probar), `open` (abrir una sesión) y `default_port`.
- `DbSession`: lo que se hace con la conexión abierta. Catálogo (`list_*`, `table_details`, `table_ddl`, `schema_details`),
  `run`, `table_data`, `stream` (exportar y agentes), `estimate`, `connection_access`, `table_access`, `update_rows`,
  `quote_ident`, `quote_literal` y `close`. Los de edición responden «no admitido» si el motor no los implementa.

## Crates

| Crate | Uso |
|---|---|
| `tauri` 2 | App y comandos |
| `serde`, `serde_json` | Serialización hacia React |
| `tokio`, `tokio-util` (`CancellationToken`) | Asíncrono y cancelación |
| `async-trait`, `thiserror`, `tracing` | Trait de drivers, errores, logs |
| `tokio-postgres` + `deadpool-postgres` + `postgres-native-tls` | PostgreSQL (hecho) |
| `rusqlite` (bundled) | SQLite (hecho) y base de datos local |
| `mysql_async` | MySQL/MariaDB/TiDB (hecho) |
| `tauri-plugin-dialog` | Selector de archivos nativo |
| `tiberius` | SQL Server |
| `duckdb`, `rsfbclient` | DuckDB y Firebird |
| `reqwest` | ClickHouse y libSQL, por HTTP |
| `modules/query/split.rs` (propio) | Separar sentencias y ubicar errores en línea/columna |
| `keyring` | Contraseñas en el llavero del sistema |
| `tauri-plugin-updater` | Actualizaciones automáticas |
| `russh` (con `ring`) | Túnel SSH (hecho) |

## Reglas del backend

1. **Solo lectura real**, no solo por palabras clave, y que **el propio SQL no pueda quitar** (`COMMIT`,
   `BEGIN READ WRITE`, `SET … READ WRITE` o varias sentencias juntas):
   - PostgreSQL: `default_transaction_read_only = on` al conectar y, además, cada sentencia del editor en su propia
     transacción `READ ONLY` (un `SET` o un `COMMIT` del usuario no alcanza a la siguiente). El servidor prepara una
     sola sentencia cada vez.
   - MySQL: `SET SESSION TRANSACTION READ ONLY` al conectar y, antes de cada sentencia del editor, el servidor la
     prepara (si hay varias juntas, error de sintaxis y no se ejecuta ninguna) y se vuelve a poner el candado de
     sesión y `START TRANSACTION READ ONLY`. No se confía en el separador propio: `--x` no es comentario en MySQL.
   - SQLite: abrir con `mode=ro` (no se puede deshacer desde el SQL).
   - SQL Server: no tiene modo de sesión equivalente. Se rechazan (`mssql/guard.rs`) los scripts con palabras que
     escriben, ejecutan código o cierran la transacción (INSERT, EXEC, SELECT … INTO, COMMIT…, fuera de cadenas y
     comentarios) y los lotes que empiezan por un nombre (un procedimiento sin `EXEC`). Además, todo corre en una
     transacción que se deshace. Recomendar igualmente un usuario con permisos de solo lectura.
   - Condición libre del visor (`rawWhere`) en PostgreSQL, MySQL y SQL Server: nunca escribe, tampoco en una conexión que
     sí puede. PostgreSQL y MySQL leen en una transacción `READ ONLY`; SQL Server exige una sola expresión y deshace la transacción.
   - `DbSession::stream` (exportar y agentes) nunca escribe, en ninguna conexión: una sola sentencia que devuelva
     filas, en transacción de solo lectura (PostgreSQL y MySQL preparan antes y no ejecutan lo que no devuelve
     filas; SQLite exige sentencias de lectura; SQL Server rechaza las palabras que escriben y deshace la transacción).
   - La última barrera es del servidor: para producción, un usuario de base de datos con permiso solo de `SELECT`.
2. **Límite y streaming:** leer filas por streaming y cortar en `limit` (marcar `truncated`). Nunca cargar tablas completas.
3. **Cancelación:** registro `runId → CancellationToken`; en PostgreSQL además `pg_cancel_backend`, en MySQL `KILL QUERY`;
   en SQL Server se cierra la conexión (el servidor para la consulta y deshace su transacción).
4. **Tipos a JSON:** cada adapter convierte sus tipos (fechas, DECIMAL como texto, UUID, binario como `"(binario N B)"` (entero al exportar), JSON tal cual o como texto si sus números se redondearían; ver `query/cells.rs`, NULL como `null`).
5. **`get_table_data`:** identificadores citados según el motor y valores como parámetros enlazados, nunca concatenados.
6. **Contraseñas:** solo en `keyring`; las conexiones devuelven `savedSecrets` (nombres), nunca los valores.
7. Los comandos devuelven `Result<T, AppError>`; `AppError` se serializa como `{ message, key?, params?, code?, line?, position? }`, más `db?` (mensaje estándar del motor) y `notices?`.
   Todo error, advertencia o aviso de una base de datos viaja como `DbMessage`
   (`modules/shared/db_message.rs`): `{ engine, severity: error|warning|notice|info, code?, message, detail?, hint?,
   context?, schema?, table?, column?, constraint?, dataType? }`. `code` es el SQLSTATE en PostgreSQL y el nombre del
   código extendido en SQLite. Los avisos de una sentencia (RAISE NOTICE, WARNING…) van en `QueryResult.messages`.
   El frontend los explica con `explainMessage` de cada motor (registro de motores) y los pinta con `db-messages`.
   Los textos propios no se escriben en el código: `AppError::new(t!("driver.couldntRead", path = p, e = e))`, con la
   clave en `backend/messages/es.json` y `en.json`. React pone el texto a partir de `key` y `params`; `message` ya va en
   el idioma actual (`modules/shared/i18n.rs`) para los agentes de IA, los avisos y el puente `nodidb mcp`. `tr!` da solo
   el texto. Un test comprueba que los dos idiomas tengan las mismas claves y parámetros y que no sobre ninguna.
8. **Nada en el hilo principal:** un `#[tauri::command]` síncrono corre en el hilo de la ventana. Los comandos de la
   base local llevan `#[tauri::command(async)]`, y lo que usa el llavero (puede esperar a un aviso del sistema) va
   dentro de `commands::blocking` (`spawn_blocking`).
9. **Contar aparte y con tope:** la página (`get_table_data`) no cuenta. El total lo da `count_table_rows`, que para a las 200.000
   filas o a los 3 s (`modules/query/totals.rs`); el frontend lo reutiliza al paginar u ordenar. Las dos lecturas reciben un
   `CancellationToken` y cada driver las para en el servidor.

## Configuración de Tauri con estas carpetas

La carpeta se llama `backend/` en lugar de `src-tauri/`. Valores en `backend/tauri.conf.json`:

- `build.devUrl`: `http://localhost:8443` (el puerto fijo de Vite en `frontend/vite.config.ts`).
- `build.frontendDist`: `../frontend/dist`.
- `build.beforeDevCommand` / `beforeBuildCommand`: `pnpm dev` / `pnpm build` con `cwd: ../frontend`.
- Ventana principal con `titleBarStyle: Overlay` y `hiddenTitle`: la barra superior es la de React
  (`data-tauri-drag-region`, hueco de 78 px para los semáforos de macOS).

La CLI se ejecuta desde `frontend/` con `pnpm tauri dev` (el script entra en `backend/`).
`frontend/src/app/api/dataClient.ts` envía a Rust los comandos de `NATIVE_COMMANDS` y deja el resto en mocks.
