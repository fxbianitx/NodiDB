# backend/ — Rust + Tauri 2

Qué hace cada módulo y qué comandos tiene: [docs/manual/17_backend.md](../docs/manual/17_backend.md).

Backend de NodiDB (lo que en Tauri suele llamarse `src-tauri/`). React lo llama con `invoke("comando", args)`.

- Arquitectura y estructura: [docs/arquitectura/backend.md](../docs/arquitectura/backend.md)
- Comandos que debe implementar: [docs/arquitectura/comandos.md](../docs/arquitectura/comandos.md)

Requisitos: Rust (`rustup`) y las Xcode Command Line Tools en macOS.

## Tests

```bash
cd backend
cargo test                      # acciones de conexiones con SQLite en memoria y llavero falso
cargo test -- --include-ignored # además, llavero real y PostgreSQL de Docker (ver abajo)
```

Los tests de PostgreSQL usan la base de ejemplo de Docker (puerto **5433**, usuario `dev`, contraseña `dev123`,
base `tienda`):

```bash
docker compose -f docker/compose.yaml up -d postgres
```

Los de SQLite crean su propio archivo temporal. Para probar en la app hay una base de ejemplo en
`docker/sqlite/tienda.db` (se regenera con `sqlite3 tienda.db < tienda.sql`).

## Arrancar

```bash
cd frontend
pnpm tauri dev      # arranca Vite (puerto 8443) y abre la ventana de escritorio
pnpm tauri build    # instalador en backend/target/release/bundle/
```

La CLI de Tauri está en `frontend/` (`@tauri-apps/cli`); el script `tauri` entra en `backend/` antes de ejecutarla.
Vite usa `strictPort`: si ya hay otro `pnpm dev` en el 8443, ciérralo antes de `pnpm tauri dev`.

## Publicar una versión (actualizaciones automáticas)

La app consulta `https://github.com/fxbianitx/nodidb-releases/releases/latest/download/latest.json` (endpoint en
`tauri.conf.json`, `plugins.updater`), compara con su versión y, si hay una nueva, ofrece instalarla y reiniciar.
En macOS la app se firma además «en local» (`signingIdentity: "-"` en `tauri.release.conf.json`): sin eso, la firma que deja el
compilador no vale para el paquete y un Mac con chip Apple diría que está dañado, sin dejar abrirlo. Con un certificado de Apple,
se quita esa línea y se pone el suyo.

Cada paquete va firmado con la clave de `~/.tauri/nodidb.key`; la app solo acepta lo firmado con ella
(clave pública en `tauri.conf.json`). **Si se pierde la clave privada, las apps instaladas no podrán actualizarse:
guárdala también en un gestor de contraseñas.**

Las versiones se publican en `fxbianitx/nodidb-releases` (solo instaladores y `latest.json`), aparte del código: es la dirección
que llevan dentro las apps ya instaladas, así que no puede cambiar.

Una vez, en los secretos de `fxbianitx/NodiDB`: `TAURI_SIGNING_PRIVATE_KEY` (contenido de `~/.tauri/nodidb.key`),
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (vacío) y `RELEASES_TOKEN` (token de GitHub de grano fino con
«Contents: read and write» solo sobre `nodidb-releases`).

Cada versión:

```bash
cd frontend
pnpm version:set 0.2.0          # tauri.conf.json, Cargo.toml y package.json
git commit -am "NodiDB 0.2.0" && git tag v0.2.0 && git push && git push origin v0.2.0
```

Antes de la etiqueta conviene probar los instaladores sin publicar nada: `gh workflow run installers.yml -f plataformas=windows-linux`
(o en GitHub, Actions › Instaladores de prueba) los deja 7 días como archivos descargables de esa ejecución.

`release.yml` compila y deja un **borrador** de release en `nodidb-releases`; al publicarlo (con sus novedades) las apps lo ven.
Los paquetes de actualización solo se generan con `--config tauri.release.conf.json` (necesita la clave), así que
`pnpm app` y `pnpm tauri build` siguen funcionando sin ella. Para generar uno en local:
`TAURI_SIGNING_PRIVATE_KEY="$(cat ~/.tauri/nodidb.key)" pnpm tauri build --config tauri.release.conf.json`.

## Añadir un motor

1. Crear `src/infrastructure/drivers/<motor>/` que implemente `DbDriver` y `DbSession`
   (`src/modules/shared/ports/db_driver.rs`).
2. Registrarlo en `src/infrastructure/drivers/mod.rs` (`Drivers::driver`).
3. Errores y avisos: conviértelos a `DbMessage` (`engine`, `severity`, `code` propio del motor, tabla/columna si se
   conocen) con `AppError::from_db`, y añade `explainMessage` a la definición del motor en el frontend.

4. Quitar `comingSoon` de su definición en el frontend (`frontend/src/app/modules/connections/engines/definitions/`).

No hace falta tocar comandos.

## Cómo se pasa un comando de mock a Rust

1. Implementar el comando en `src/commands/` (fino) y su lógica en `src/modules/<dominio>/`.
2. Registrarlo en `src/app/mod.rs` (`generate_handler!`).
3. Añadir su nombre a `NATIVE_COMMANDS` en `frontend/src/app/api/nativeCommands.ts`.

En la app de escritorio, los comandos de esa lista van a Rust y el resto sigue con mocks; en el navegador todo
usa mocks. Así se migra comando a comando sin romper nada.

## Hecho

- **Conexiones** (`list_connections`, `save_connection`, `delete_connection`, `connect`, `disconnect`):
  - Se guardan en SQLite local: `~/Library/Application Support/dev.nodidb.app/nodidb.db`
    (tabla `connections`, JSON sin secretos; migraciones con `PRAGMA user_version`).
  - Los secretos van al llavero del sistema (Keychain en macOS): servicio `dev.nodidb.app`,
    cuenta `<id de conexión>/<nombre del secreto>`. En SQLite solo queda la lista `savedSecrets`.
  - Borrar una conexión borra sus secretos; desactivar «Recordar contraseñas» también.
  - `connect` reúne los secretos (llavero + los escritos al conectar), abre la sesión con el driver del motor y,
    si funcionó, guarda los que se pidió recordar y marca `lastUsedAt`. Si el backend se reinicia, la sesión se
    reabre sola con los secretos del llavero.
- **Historial y consultas guardadas** (`list_history`, `add_history_entry`, `delete_history_entry`, `clear_history`,
  `list_saved_queries`, `save_saved_query`, `delete_saved_query`): en la misma SQLite local (tablas `history` y
  `saved_queries`, migración 2). El historial se recorta a las N entradas más recientes (ajuste del frontend).
  `import_history` / `import_saved_queries`: la primera vez, el frontend trae lo que antes guardaba en localStorage
  (sin los ejemplos iniciales) y lo borra de allí.
- **Diagramas ER** (`list_saved_diagrams`, `get_saved_diagram`, `create_saved_diagram`, `update_saved_diagram`,
  `delete_saved_diagram`, `get_er_layout`, `save_er_layout`): tablas `saved_diagrams` y `er_layouts` (migración 3).
  Lo propio del dibujo (tablas, posiciones, vista, zoom) se guarda tal cual lo envía el frontend. `import_diagrams`
  trae una vez lo que había en localStorage.
- **Driver PostgreSQL** (`src/infrastructure/drivers/postgres/`, tokio-postgres + deadpool):
  - `test_connection`, explorador completo (`list_*`, `get_table_details`, `get_table_ddl`, `get_schema_relations`),
    `run_query` (con cancelación y límite de filas por cursor) y `get_table_data` (filtros como parámetros enlazados).
  - Un pool por base de datos (el explorador puede cambiar de base). SSL: `disable`, `prefer`, `require`,
    `verify-ca`, `verify-full`, con CA y certificado de cliente.
  - Solo lectura impuesta por el servidor (`default_transaction_read_only`), `search_path` y nombre de aplicación.
  - Valores a JSON por tipo (NUMERIC exacto como texto, fechas ISO, arrays, enum, inet, interval, jsonb…).
  - CockroachDB: además, certificado de cliente (`client-cert`; `client_key.rs` convierte las claves de `cockroach cert`) y
    `opt.cluster`, que va en las opciones de arranque. Pruebas: `docker/certificado/start.sh`.
  - Autenticación: usuario y contraseña, o `.pgpass` (`PGPASSFILE` o `~/.pgpass`, mismas reglas que psql: comodines `*`, escapes `\` y permisos 0600).
  - Aún no: autenticación AWS IAM / Azure / Kerberos (avisan con un error claro; en la interfaz salen como «Próximamente»).
- **Driver SQLite** (`src/infrastructure/drivers/sqlite/`, rusqlite con SQLite incluido):
  - Abre el archivo sin crearlo (avisa si no existe o no es SQLite). Admite `~/`.
  - «Esquemas» = `main` y las bases adjuntas. Explorador completo (columnas, FKs, índices, relaciones, DDL original).
  - Dos conexiones: explorador y consultas, para que una consulta larga no bloquee el árbol.
  - Cancelar y tiempo máximo interrumpen la consulta (`sqlite3_interrupt`).
  - Solo lectura: se abre en modo lectura y con `PRAGMA query_only`.
  - Aún no: bases cifradas con SQLCipher.
- **Driver MySQL** (`src/infrastructure/drivers/mysql/`, mysql_async): sirve a **MySQL, MariaDB y TiDB**.
  - Explorador completo desde `information_schema`. En MySQL base = esquema: cada base es su único esquema.
    Las bases internas (`mysql`, `sys`, `information_schema`, `performance_schema`) se ocultan.
  - `run_query`: a los SELECT sin LIMIT propio se les añade `LIMIT n+1 OFFSET m` (MySQL no tiene cursores en el
    protocolo de texto); si no se puede, se leen las filas necesarias y se descarta el resto. Las advertencias
    (`SHOW WARNINGS`) llegan como avisos del resultado. Errores de sintaxis (1064) con línea y columna.
  - Separador de sentencias con el dialecto MySQL: `\'` en cadenas, comentarios `#` y `DELIMITER //` para
    procedimientos y triggers.
  - Cancelar = `KILL QUERY` desde otra conexión. Tiempo máximo: `max_execution_time` (MySQL/TiDB, solo SELECT)
    o `max_statement_time` (MariaDB).
  - Solo lectura impuesta por el servidor (`SET SESSION TRANSACTION READ ONLY`): bloquea también CREATE/DROP.
  - SSL: `disabled`, `preferred` (reintenta sin TLS si el servidor no lo admite), `required`, `verify_ca`,
    `verify_identity`, con CA propia. Aún no: certificado de cliente.
  - Autenticación: contraseña (incluye `caching_sha2_password`), texto plano (LDAP/PAM), ed25519 y socket Unix
    de MariaDB (no a través de túnel). Aún no: AWS IAM.
  - Errores con el número del servidor como código (`1062`, `1146`…) y tabla/columna/restricción extraídas del texto.
- **Túnel SSH** (`src/infrastructure/ssh/`, russh con `ring`) para todos los motores de red, sin tocar los drivers:
  `drivers/tunneled.rs` envuelve cada driver, abre el túnel y le pasa el puerto local en `ConnectConfig.dial`
  (`host`/`port` siguen siendo los del servidor, para verificar TLS y para `.pgpass`). Se cierra con la sesión.
  - Autenticación: clave privada (con frase, `~/` admitido), contraseña o agente (`SSH_AUTH_SOCK`; en Windows el
    agente de OpenSSH o Pageant). Secretos `sshPassword` y `sshPassphrase` en el llavero.
  - Huella del servidor: se acepta si coincide con `~/.ssh/known_hosts` o con el `known_hosts` de NodiDB (carpeta de
    datos de la app); si es nueva, se apunta en el de NodiDB; si cambió, se rechaza con un aviso.
  - Antes de dar el túnel por bueno comprueba que el bastión llega a la base, para dar un error claro.
  - Mantiene viva la sesión (keepalive cada 30 s). Pruebas: bastión de `docker/ssh` y `cargo test -- --ignored ssh`.
- **Exportar** (`src/modules/export/`, comando `export_data`): vuelve a ejecutar la sentencia en solo lectura y
  escribe todas las filas por lotes (`DbSession::stream`) a CSV, TSV, JSON, SQL (INSERT con las comillas del
  motor), Markdown o Excel (`rust_xlsxwriter` en memoria constante; pasa a otra hoja tras 1 048 576 filas).
  Progreso con el evento `export-progress` y cancelación con `cancel_query`. Un archivo por formato en `formats/`.
- **Estimar el plan** (comando `estimate_query`, `DbSession::estimate`): `EXPLAIN` sin ejecutar, con 3 s de límite.
  Devuelve las tablas recorridas enteras sin índice y sus filas; el editor lo usa para avisar de consultas pesadas
  en producción y preproducción. SQLite devuelve `None`.
- **Agentes de IA** (`src/modules/agents/`, `src/infrastructure/mcp/`, `src/app/agents.rs`): servidor MCP en
  127.0.0.1 (HTTP con clave, respuestas JSON sin SSE; `hyper`) y puente stdio `nodidb mcp` para clientes que lanzan
  procesos. Herramientas sin Tauri ni MCP (`tools.rs`): listar conexiones, bases, tablas y estructura; `query` con
  `DbSession::stream` (solo lectura, 1000 filas, tiempo máximo de la conexión, rechazo por plan en producción y
  preproducción); `open_table` y `open_query` abren en la interfaz (evento `agent-open`). Enlaces `nodidb://`
  (`links.rs`, `tauri-plugin-deep-link`; en Windows y Linux con `tauri-plugin-single-instance`). Ajustes en
  `agents.json` (permisos 600). `infrastructure/mcp/clients.rs`: registro de IAs (una estrategia por cliente:
  archivo y forma de la entrada) para conectarlas con un clic; escritura atómica, copia `.nodidb.bak`, mismo orden
  de claves (`serde_json` con `preserve_order`) y sin tocar archivos que no son JSON simple. Pruebas: `cargo test agents mcp`.
- **Edición de filas** (`src/modules/editing/`, comandos en `src/commands/editing.rs`): reglas comunes (si la tabla
  es editable, validar la petición, comparar los valores originales, sentencia para mostrar) y, por motor, un
  `edit.rs` en cada driver con lo que solo él sabe: permisos (`connection_access`, `table_access`) y el UPDATE en una
  transacción que bloquea la fila, comprueba que no cambió y devuelve cómo quedó. `DbSession` trae los tres métodos
  con una respuesta «no admitido» por defecto, así un driver nuevo es de solo lectura hasta que los implemente.
  Pruebas: `cargo test editing sqlite` y, con Docker, `cargo test -- --ignored permisos_y_edicion`.
- **Selector de archivos nativo** (`tauri-plugin-dialog`) para la ruta de SQLite, claves y certificados.
- **Motores sin driver**: Rust responde `NO_DRIVER`. En la interfaz salen como «Próximamente» (`comingSoon` en su
  definición) y no se pueden conectar; nunca se muestran datos de ejemplo como si fueran reales.
- `app_info`: nombre, versión, sistema y arquitectura (se ve en Ajustes → Acerca de).
- Permisos (`capabilities/default.json`) para todas las ventanas: crear ventanas, enfocar, título y arrastre
  de la barra superior (`titleBarStyle: Overlay`).
- `AppError` (`src/modules/shared/errors.rs`): llega a React como `CommandError` con `code`, `line` y `position`.
