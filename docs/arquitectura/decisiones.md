# 01 Decisiones técnicas

| # | Decisión | Motivo |
|---|---|---|
| 1 | **Tauri 2 + Rust** en lugar de Electron | Instaladores de pocos MB y mucho menos consumo de RAM; Rust es rápido para manejar resultados grandes. |
| 2 | **Un solo repositorio** (`frontend/` + `backend/`) | Tauri compila frontend y backend en un solo ejecutable; dos repositorios solo complicarían la integración. |
| 3 | **Un solo código para macOS, Windows y Linux** | Dos apps nativas duplicarían todo el trabajo con poca ganancia de rendimiento. |
| 4 | Carpeta `backend/` en lugar de `src-tauri/` | Consistencia con NodiFade. Tauri encuentra el proyecto por `tauri.conf.json`. |
| 5 | **Sin Docker para la app** | Es una app de escritorio con ventana; macOS solo compila en macOS. Docker se usa únicamente para bases de datos de prueba. |
| 6 | **Arquitectura hexagonal híbrida y modular** (como NodiFade) | Código ordenado y fácil de entender para personas y para la IA. Ports solo donde hay dependencias externas (motores, llavero, almacenamiento). |
| 7 | **Frontend primero con mocks** detrás de `dataClient` | Permite diseñar la interfaz sin backend; el cambio a Tauri toca un solo archivo. |
| 8 | **Leer primero; editar fila a fila y explícito** | El uso real es consultar, sobre todo en producción. Las conexiones nuevas son de solo lectura; editar es por fila, con los permisos reales del servidor y solo desde la app (ver «Edición de filas»). |
| 9 | **Sin servidor propio** | Configuración, historial y consultas guardadas son locales; las contraseñas van al llavero del sistema. |
| 10 | **Actualizaciones con GitHub Releases** + `tauri-plugin-updater` | Gratis y sin VPS: solo se necesitan archivos estáticos (`latest.json` e instaladores) firmados con la clave del updater. |
| 11 | Estilo visual propio inspirado en editores de código modernos | Tema oscuro/claro con acento rojo, sin logos ni marcas de terceros. |
| 12 | **Datos locales sin nube**: ajustes en el `localStorage` del visor, datos estructurados en **SQLite embebido** y contraseñas en el llavero (`keyring`) | SQLite es un motor que vive dentro de la app como un archivo, sin servidor ni conexión. Ver "Almacenamiento local". |
| 13 | **Un motor = una estrategia** (`connections/engines/definitions/<id>.ts`) | Cada motor declara sus campos, métodos de autenticación, SSL y SSH; el formulario se genera a partir de ahí. Añadir un motor no toca formularios ni otros módulos. En Rust, el equivalente es un adapter por motor detrás del trait `DbDriver`. |
| 14 | **Pantalla de conexiones al iniciar** y **una conexión por ventana** | Como Beekeeper: no se puede trabajar sin conectar. Cambiar de conexión desde la barra superior cierra las pestañas de la anterior (se guardan por conexión). Varias conexiones a la vez = varias ventanas. |

## Almacenamiento local

Todo queda en la carpeta de datos de la app (`~/Library/Application Support/dev.nodidb.app` en macOS,
`%APPDATA%\dev.nodidb.app` en Windows, `~/.local/share/dev.nodidb.app` en Linux). Nada sale del equipo.

| Qué | Dónde | Por qué |
|---|---|---|
| Ajustes (tema, idioma, editor, consultas) | `localStorage` del WebView | Pocos datos, se leen al iniciar. |
| Ajustes de los agentes de IA, con su clave | `agents.json` | Los lee también el puente `nodidb mcp`, que no abre la ventana. |
| Conexiones (sin contraseña), historial, consultas guardadas, diagramas guardados, posiciones del diagrama ER | `nodidb.db` (SQLite, crate `rusqlite`) con migraciones | Búsquedas, filtros y miles de filas sin cargar todo en memoria. |
| Estado de la interfaz: pestañas abiertas, sección de Ajustes, base/esquema elegidos y nodos abiertos del explorador, sub-pestaña/página/orden/filtros de cada tabla, vista/zoom/posición de cada diagrama | `localStorage` del WebView (stores `persist` de Zustand) | Es estado de pantalla, no datos del usuario: si se pierde no pasa nada. Se descartan los más antiguos (100 tablas, 50 diagramas). |
| Contraseñas | Llavero del sistema (Keychain / Credential Manager) con `keyring` | Cifrado por el sistema; nunca en archivos. |

En el navegador (`pnpm dev`) no hay backend: los mocks usan `localStorage` detrás de los services.

## Rendimiento

| Decisión | Por qué |
|---|---|
| Monaco local y recortado (`@monaco` → `utils/monaco/monacoEditor.ts`), sin CDN | Funciona sin internet y no carga los workers de otros lenguajes (~9 MB menos). |
| Páginas con `React.lazy` (editor, diagrama ER, ajustes, visor de tabla) | El arranque carga ~810 KB de JS en lugar de 1,47 MB. |
| Resultados de pestañas cerradas se liberan (`queryRunsStore.prune`) | Las filas no se quedan en memoria tras cerrar la pestaña. |
| Guardado diferido de stores persistidos (`deferredStorage`) | No se escribe `localStorage` en cada tecla o movimiento. |
| Total aparte de la página, con tope de filas y de tiempo (`count_table_rows`) | Contar con un filtro sin índice recorre la tabla entera: no debe hacer esperar a la página ni cargar un servidor de producción. |
| Diagrama ER: solo nodos visibles desde 60 tablas | Esquemas grandes se mueven con fluidez; al exportar se pintan todos. |
| Base local y llavero fuera del hilo de la ventana | La interfaz no se congela si el llavero pide permiso. |

Referencia en macOS (Apple Silicon): `.app` de 9,6 MB (DMG de 5,9 MB) y ~96 MB de memoria en reposo recién abierta (antes de la auditoría, ~260 MB), sin consumo de
CPU. Beekeeper Studio 6.3.4, en la misma prueba: ~733 MB de memoria y 1,2 GB en disco.

## Distribución

- El usuario final solo instala el `.dmg` (macOS) o el `.msi`/`.exe` (Windows). No necesita Rust, Node, Docker ni drivers.
- macOS usa el WebKit del sistema; Windows usa WebView2 (incluido en Windows 10 y 11).
- Sin firma de código aparecen avisos de Gatekeeper/SmartScreen la primera vez. Firmar requiere Apple Developer (99 USD/año) y un certificado de Windows.

## Modo producción seguro

- **Entorno explícito** (`environment` en la conexión: desarrollo, pruebas, preproducción, producción) en lugar de
  deducirlo del color: el color es del usuario; el entorno decide los avisos. Conexiones antiguas: rojo o carpeta
  «Producción» cuentan como producción.
- **Confirmaciones en el frontend** (`riskGuard.ts`), sobre el SQL sin comentarios ni textos y solo en el nivel
  principal (un WHERE dentro de una subconsulta no cuenta). Es una red de seguridad, no un permiso: para impedir
  escrituras de verdad está «Solo lectura», que el backend refuerza con transacciones de solo lectura.
- **Consultas pesadas por el plan**, no por heurística de texto: `EXPLAIN` sin ejecutar y solo en producción y
  preproducción. Si el plan tarda más de 3 s o falla, se ejecuta sin aviso: el aviso nunca debe bloquear.

## Edición de filas

- **Por clave primaria completa, varias filas en una transacción.** Sin clave no hay forma segura de saber qué fila
  cambiar (`ctid` o `rowid` cambian o no existen en todos los motores), así que esas tablas no se editan. Los cambios
  de varias filas se guardan juntos: todas o ninguna, y el error dice qué fila falló.
- **Valores como texto y conversión en el motor** (`CAST($n::text AS tipo)` en PostgreSQL, parámetros `?` en MySQL,
  `CAST(@Pn AS tipo declarado)` en SQL Server —`datetime` vía `datetime2` para no depender de `DATEFORMAT`—,
  afinidad en SQLite): el servidor valida tipos y tamaños igual que en un UPDATE escrito a mano, y nunca se concatena
  un valor en el SQL.
- **Control de concurrencia optimista:** se guardan los valores que vio el usuario y, antes de escribir, se bloquea la
  fila y se comparan. Si alguien la cambió o la borró, no se escribe nada y se explica (código `CONFLICT`). Es más
  barato y claro que bloquear mientras se edita.
- **Los permisos los decide el servidor:** réplica, `read_only`, `default_transaction_read_only` y privilegios por
  columna se consultan, no se suponen; la barra de estado los muestra. Lo que no se puede saber de antemano (roles de
  MySQL sin datos de privilegios) se deja al servidor, que responde con un error claro.
- **Cambios pendientes en memoria por tabla y por clave**, no por posición: sobreviven a cambiar de página o de
  pestaña, y nunca se aplican a otra fila. No se guardan en disco: al cerrar la app se pierden.
- **Añadir y borrar en el mismo guardado.** Una transacción en orden borrar → editar → añadir (así se puede borrar una
  fila y volver a crear su clave). Las filas nuevas solo llevan las columnas rellenadas; el resto, su DEFAULT. Borrar
  va por la clave: si la fila ya no existe, no se borra nada. Tras añadir o borrar se relee la página (el orden y el
  total cambian); tras editar basta con poner la fila guardada en su sitio.
- **«Solo lectura» se aplica reabriendo la sesión.** El ajuste vive en la conexión al servidor (transacciones de solo
  lectura, archivo SQLite abierto para leer), así que cambiarlo exige reabrirla. El registro de sesiones guarda la
  configuración con la que se abrió cada una (en memoria) para reabrirla sin volver a pedir la contraseña.
- **Solo la persona edita.** Los agentes de IA siguen en solo lectura: no hay herramienta MCP de escritura.
- **Producción:** la sentencia exacta (vista previa del backend, `dryRun`) se confirma antes de guardar si
  «Confirmar escrituras en producción» está activo. Cada guardado, bien o mal, va al historial.

## Agentes de IA (MCP)

- **Servidor dentro de la app, no aparte:** las herramientas usan las mismas sesiones, el llavero y la ventana
  (abrir tablas). Transporte HTTP en 127.0.0.1 con clave y comprobación de `Origin` (una web no puede llamarlo);
  respuestas JSON sin SSE, que el protocolo permite. Para clientes que solo lanzan procesos, el propio ejecutable
  hace de puente (`nodidb mcp`), sin segundo binario.
- **Solo lectura siempre:** `query` va por `DbSession::stream` (transacción de solo lectura de cada motor). Para
  escribir, el agente usa `open_query` y el usuario ejecuta con las confirmaciones del modo producción seguro.
- **Los enlaces nunca llevan SQL libre:** solo filtros columna + operador + valor (el visor los enlaza como
  parámetros), porque un enlace puede venir de cualquier sitio. Los agentes (con clave) sí pueden pasar `where` en
  `open_table`, porque los filtros simples no cubren cálculos ni OR: se prueba antes con `AND 1 = 0` en una transacción
  de solo lectura y se rechazan `;` y comentarios, que podrían anular el orden y la paginación del visor.
- **MCP a mano (`protocol.rs`) en lugar de un SDK:** solo hacen falta initialize, ping, tools/list y tools/call;
  `hyper` ya estaba en el árbol de dependencias (actualizaciones), así que el servidor apenas pesa.
- **Desactivado por defecto** y con la clave en `agents.json` con permisos 600 (el puente la lee de ahí); el
  llavero pediría permiso cada vez que el puente arranca.
- **Conectar IAs con un clic editando su archivo** (no con su CLI: una app de escritorio no hereda el PATH de la
  terminal). Solo la entrada `nodidb`, nunca sin que el usuario pulse el botón, con copia previa, escritura atómica y
  respetando orden de claves y permisos. Un archivo con comentarios (JSONC) no se toca: se ofrece la configuración
  manual.


## SQL Server

- **Lotes separados por `GO`**, como SSMS y sqlcmd: cada lote se envía entero (las variables `@x` y `CREATE
  PROCEDURE` solo funcionan así) y cada conjunto de filas es un resultado. Los lotes que solo modifican (UPDATE,
  CREATE TABLE…) se ejecutan con `sp_executesql` para saber cuántas filas cambiaron; las definiciones de vistas,
  procedimientos, funciones y triggers y los que abren o cierran transacciones van como lote normal porque
  `sp_executesql` no los admite.
- **Límite de filas sin cursores:** las filas de más se leen y descartan un momento (hasta 50.000 o 0,4 s) y, si sigue
  llegando, se envía `Attention` para que el servidor pare. Pararlo cuando ya había terminado deja la conexión
  desfasada (tiberius no espera el aviso tardío), así que en ese caso se abre otra.
- **Una transacción abierta no vuelve al pool:** si el script deja `BEGIN TRAN` sin cerrar, se cierra la conexión (el
  servidor la deshace) y se avisa.
- **TLS en macOS:** la TLS del sistema escribe cada registro del handshake por separado y SQL Server espera el vuelo
  en un solo paquete PRELOGIN; `drivers/mssql/stream.rs` los junta antes de enviarlos. Se mantiene `native-tls`
  (rustls en tiberius obliga a aws-lc-rs, que necesita CMake en Windows).
- **Windows (NTLM) solo en la app de Windows:** fuera de Windows tiberius necesita `sspi-rs`, que choca con la
  versión de `crypto-bigint` de russh.

## Avisos de seguridad en dependencias (2026-12-25)

Se revisa con `pnpm audit` (en `frontend/`) y, para Rust, con `cargo audit` o comparando `Cargo.lock` con
osv.dev. App y web: ninguno pendiente.

- **dompurify (app):** Monaco lleva dentro una copia antigua, que `pnpm audit` no mira. `pnpm.overrides` sube el paquete y un
  alias de `vite.config.ts` hace que Monaco lo use. Quitar las dos cosas cuando Monaco traiga la 3.5 o posterior.
- **css-select, css-what y domutils (web):** los pide `svgo` (de Astro), aún en versiones con avisos; `pnpm.overrides` los sube.
  Quitarlo cuando `svgo` se actualice.
- **Rust, sin arreglo disponible:** `curve25519-dalek` 4 (lo pide `mysql_async`; el fallo solo afecta a AVX-512, que no se
  activa), `rand` 0.7 (lo pide `tiberius` para Windows NTLM; gravedad baja) y `chrono`, `zbus_names` y `zvariant`, sin
  mantenimiento pero sin fallo conocido.
