# NodiDB — frontend

Cliente de bases de datos (conectar, explorar, consultar y editar filas, con permisos reales).
Este proyecto es solo el frontend. En la app de escritorio, los datos los da el backend en Rust; en el navegador
(`pnpm dev`) son simulados (mocks), con **los mismos nombres de comando y los mismos tipos**.

Stack: React 19 · TypeScript estricto · Tailwind CSS v4 · componentes estilo shadcn/ui (Radix) ·
lucide-react · zustand · sonner · Monaco · TanStack Table/Virtual.

---

## Arquitectura

```
src/app/
  api/              dataClient.ts (invoke<T>), mockRegistry.ts, mockRows.ts (generador para mocks)
  commands/         commandRegistry.ts — registro central de comandos (paleta + atajos globales)
  components/ui/    componentes base (Button, IconButton, Input, Select, Dialog, Tabs, Tooltip…)
  components/shared/ piezas de la app (AppShell, ActivityBar, StatusBar, EmptyState, ErrorState…)
  context/          estado global real: tema, conexión activa, layout
  hooks/            hooks globales (atajos, redimensionado, listas virtuales)
  i18n/             idioma actual, textos comunes y utilidades para los diccionarios de cada módulo
  utils/            utilidades globales (formato, plataforma, atajos, Monaco)
  modules/<modulo>/
    pages/ components/ hooks/ services/ types/ data/ constants/ utils/ state/ i18n/ [commands/]
    index.ts        API pública del módulo
```

### Flujo de datos

```
Component ──props──▶ (solo UI)
    ▲
  Hook  ──▶ Service ──▶ dataClient.invoke("comando", args) ──▶ backend (app) / mockRegistry (navegador)
```

### Reglas

1. **Pages** solo componen componentes. Sin lógica.
2. **Components** solo muestran UI y reciben props. Sin llamadas a datos.
3. **Hooks** manejan el estado, la lógica y la carga de datos.
4. **Services** son la única puerta a los datos y siempre usan `invoke("nombre_comando", args)`.
5. **Mocks** viven en `data/` de cada módulo y se registran en `mockRegistry`. Solo los importa el
   service de su módulo. Un mock puede consultar otro mock a través del registro (`getMock`), nunca
   importando código de otro módulo.
6. Un módulo solo importa de otro a través de su **`index.ts`**. Las capas globales (`api`, `components`,
   `context`, `hooks`, `i18n`, `utils`, `commands`) no importan módulos.
7. Ningún archivo de código supera las **200 líneas**.
8. Nada de `any`. Los tipos de cada módulo están en su carpeta `types/`.
9. Los comandos van en **snake_case** (`list_connections`, `run_query`…): son el contrato con el backend.

**Estado persistido.** Los datos de dominio (historial, consultas guardadas, conexiones…) pasan por
services. El estado de interfaz (layout, pestañas abiertas, SQL de cada pestaña, nodos expandidos y
ajustes) se persiste directamente con `zustand/persist` en `localStorage`.

**Dependencias entre módulos sin ciclos.** Cuando un módulo necesita una acción de otro que a su vez
depende de él (por ejemplo, "abrir tabla" desde el explorador), la recibe como **prop/callback** que
inyecta `workspace`.

### Convenciones de UI

- **Colores:** nunca un color fijo en un componente. Siempre por variables CSS del tema (`--bg`, `--bg-sidebar`,
  `--accent`…) expuestas como colores de Tailwind (`bg-sidebar`, `text-muted`…) o con `var(--x)` donde Tailwind
  no llega (SVG, estilos en línea). `--accent-text` es el acento como **texto**; para errores y producción se usan
  `text-error`, `bg-error-solid` y `bg-error-soft`, nunca el acento (en otros temas el acento no es rojo).
- **Contraste:** texto, estados y tipos de dato cumplen AA (4.5:1) sobre `--bg`, `--bg-sidebar` y `--bg-panel` en
  todos los temas; lo comprueba `context/theme/themes.test.ts`.
- **Foco:** anillo de 1px `--accent` (`focusRing` en `components/ui/styles.ts`), con `:focus-visible`
  global de respaldo.
- **Iconos:** todo `IconButton` lleva `aria-label` y tooltip con su nombre y atajo.
- **Movimiento:** transiciones de 120 ms como máximo; se respeta `prefers-reduced-motion`.
- **Estados:** carga con `ListSkeleton`/`Skeleton`, vacío con `EmptyState` (icono, texto y acción) y error
  con `ErrorState` (mensaje y Reintentar).
- **Atajos:** se escriben de forma neutral (`mod+shift+f`). `Kbd` los muestra como ⌘ en macOS y Ctrl en
  Windows/Linux; en frases, `shortcutLabel()` (nunca «⌘S» escrito a mano). Cada sistema tiene además sus
  alternativos (`ALTERNATES` en `utils/shortcuts.ts`): F5, Ctrl+F4 y Ctrl+AvPág/RePág en Windows; ⌘⌥→/← en Mac.
  En la app instalada de Windows se bloquean los atajos del navegador (F5 recargar, Ctrl+P imprimir…).
- **Ventana:** en macOS, semáforos sobre la barra propia (`titleBarStyle: Overlay`); en Windows, sin marco del
  sistema (`backend/tauri.windows.conf.json`) y con `WindowControls` a la derecha; en Linux, barra del sistema.

---

## Textos e idiomas

La interfaz está en español e inglés. La capa `i18n/` es propia (sin librería):

- **Diccionarios:** `modules/<modulo>/i18n/es.ts` y `en.ts` (o carpetas `es/` y `en/` si no caben en 200 líneas), con una
  sección por archivo que los usa. Los textos de las capas globales y los que se repiten están en `i18n/common/`.
  `en` se declara como `typeof es`: si falta una clave o cambia un parámetro, falla `pnpm typecheck`.
- **Uso:** `import { txt } from '../i18n'` y `txt.saveDialog.title`; con datos, `txt.editBar.rowsSaved(n)`. Sirve igual en
  componentes, hooks, stores y utils, porque siempre lee el idioma actual. Los plurales van dentro del texto.
- **Constantes:** a nivel de módulo no se guarda el texto, que se quedaría en el idioma del arranque: se usa un getter
  (`get label() { return txt.a.b }`) o `perLocale(() => […])`. Las definiciones de motores son funciones por eso.
- **Cambio sin reiniciar:** `App` se vuelve a dibujar entera. Lo que React guarda necesita ayuda: un componente `memo`
  con textos llama a `useLocale()`, y un `useMemo` que los calcula lleva `locale` en sus dependencias.
- **Números y fechas:** con `utils/format.ts` o `intlLocale()`, nunca con un idioma fijo.
- **Mensajes de Rust:** el error trae `key` y `params`, y `dataClient` pone el texto (`backendText`) del catálogo que
  comparten los dos lados, `backend/messages/`. Sin clave, el texto es del servidor y se muestra tal cual.
- **Preferencia:** `appname-language` en `localStorage` (`system`, `es` o `en`). Sin ella, quien ya usaba la app sigue en
  español y una instalación nueva sigue al sistema (`i18n/language.ts`).

`i18n/texts.test.ts` falla si queda un texto con tildes o «comillas» españolas fuera de los diccionarios. Los datos del
usuario (carpetas, nombres de conexiones y consultas) y los datos simulados de `data/` no se traducen.

---

## Módulos

Lo que hace cada uno, función a función, está en [docs/manual](../../../docs/manual/README.md).

| Módulo | Responsabilidad |
|---|---|
| `workspace` | Composición del IDE: TitleBar, ActivityBar, SidePanel, pestañas, EditorArea, BottomPanel y StatusBar. Inyecta las acciones entre módulos. |
| `connections` | Pantalla de conexiones (inicio de cada ventana), registro de motores (`engines/`), editor por motor, cambio de conexión desde la barra superior y ventanas por conexión. |
| `explorer` | Árbol perezoso base › esquema › tablas/vistas/funciones › columnas, búsqueda y catálogo (`useSchemaCatalog`). |
| `query-editor` | Editor Monaco por pestaña, ejecución y cancelación, autocompletado, formato, bloqueo de solo lectura y confirmación en producción. |
| `results` | `ResultsGrid` reutilizable (virtualizado), visor de celdas, copiar y exportar, y panel de resultados y mensajes. |
| `table-viewer` | Pestaña de tabla: datos con filtros, orden y paginación, estructura, relaciones y DDL. |
| `editing` | Permisos de escritura (`useConnectionAccess` para la barra de estado, `useTableAccess`) y edición por filas: `useRowEditor` (cambios pendientes por tabla y clave, guardar con vista previa, confirmación en producción e historial), `EditBar` flotante y `SaveConfirmDialog`. La rejilla (`results`) solo recibe `GridEditing`. |
| `history` | Historial de ejecuciones (local), con filtros y agrupado por día. |
| `saved-queries` | Biblioteca de consultas guardadas, diálogo Guardar y vínculo con la pestaña (⌘S). |
| `command-palette` | Paleta ⌘K con búsqueda difusa y prefijos `>`, `@` y `#`. |
| `er-diagram` | Pestaña de diagrama ER por esquema: distribución automática con ELK (menos cruces), foco por tabla, leyenda, panel de detalle y posiciones guardadas. Estilos intercambiables en `er-diagram/themes/` (NodiDB, SQL Server, MySQL). |
| `settings` | Pestaña de ajustes (apariencia, diagrama ER, editor, consultas, agentes de IA, atajos, acerca de) y `settingsStore`. |
| `agents` | Servidor MCP desde Ajustes y reparto de lo que piden los agentes y los enlaces `nodidb://`. |
| `db-messages` | Ficha común de errores y avisos de la base de datos, con su explicación. |
| `updates` | Buscar e instalar versiones nuevas. |

**Comandos.** Cada módulo registra los suyos en `commands/commandRegistry.ts`
(`{ id, title, category, shortcut?, icon?, when?, run }`). La paleta, la tabla de atajos de Ajustes y
`useGlobalShortcuts` leen ese mismo registro.

---

## Contrato del backend

`invoke<T>(command: string, args?: object): Promise<T>`. Los errores se rechazan con un objeto que
tiene al menos `message` y, si el texto es de NodiDB, `key` y `params` (ver «Textos e idiomas»). En `run_query` el error tiene la forma de `QueryError`.

### Comandos

| Comando | Argumentos | Respuesta |
|---|---|---|
| `list_connections` | — | `Connection[]` *(sin secretos: solo sus nombres en `savedSecrets`)* |
| `save_connection` | `{ draft: ConnectionDraft }` | `Connection` *(crea si `draft.id` no existe; si existe, actualiza)* |
| `delete_connection` | `{ id: string }` | `null` |
| `test_connection` | `{ draft: ConnectionDraft }` | `TestConnectionResult` |
| `connect` | `{ id: string }` | `Connection` *(con `lastUsedAt` actualizado)* |
| `resume_connection` | `{ id: string }` | `Connection \| null` *(retoma la sesión abierta tras recargar; `null` si no hay)* |
| `disconnect` | `{ id: string }` | `null` |
| `list_databases` | `{ connectionId: string }` | `DatabaseInfo[]` |
| `list_schemas` | `{ connectionId: string; database: string; engine?: DbEngine }` | `SchemaInfo[]` *(`engine` es solo una pista para el mock)* |
| `list_tables` | `{ connectionId: string; database: string; schema: string }` | `TableSummary[]` |
| `list_columns` | `{ connectionId: string; database: string; schema: string; table: string }` | `ColumnInfo[]` |
| `list_functions` | `{ connectionId: string; database: string; schema: string }` | `FunctionSummary[]` |
| `get_table_details` | `{ connectionId: string; database: string; schema: string; table: string }` | `TableDetails` |
| `get_table_ddl` | `{ connectionId: string; database: string; schema: string; table: string }` | `string` |
| `run_query` | `RunQueryRequest` | `RunQueryResponse` *(error: `QueryError`)* |
| `cancel_query` | `{ runId: string }` | `null` |
| `get_table_data` | `TableDataRequest` | `TableDataResponse` *(se para con `cancel_query(runId)`)* |
| `count_table_rows` | `CountRowsRequest` | `RowTotal` *(para a las 200.000 filas o a los 3 s, salvo con `all`; se para con `cancel_query(runId)`)* |
| `get_schema_relations` | `{ connectionId: string; database: string; schema: string }` | `SchemaGraph` *(tablas, columnas y FKs del esquema; ids `schema.tabla`; sin relaciones a otros esquemas)* |

Los de permisos, edición, exportar, plan estimado, agentes de IA y «Solo lectura» están en
[docs/arquitectura/comandos.md](../../../docs/arquitectura/comandos.md).

Comandos de la base local de la app (en el navegador, `localStorage`):

| Comando | Argumentos | Respuesta |
|---|---|---|
| `list_history` | — | `QueryHistoryEntry[]` |
| `add_history_entry` | `{ entry: QueryHistoryEntry; max: number }` | `null` |
| `delete_history_entry` | `{ id: string }` | `null` |
| `clear_history` | — | `null` |
| `list_saved_queries` | — | `SavedQuery[]` |
| `save_saved_query` | `{ id?: string; data: Partial<SavedQueryDraft> & { expectedSql?: string } }` | `SavedQuery` *(sin `id` crea; con `id` actualiza. Si `expectedSql` ya no es el guardado, `SAVED_QUERY_CHANGED`)* |
| `delete_saved_query` | `{ id: string }` | `null` |
| `get_er_layout` | `{ connectionId: string; database: string; schema: string }` | `ErPositions \| null` *(posiciones movidas a mano en el diagrama)* |
| `save_er_layout` | `{ connectionId: string; database: string; schema: string; positions: ErPositions \| null }` | `null` *(`null` borra la distribución guardada)* |
| `list_saved_diagrams` | — | `SavedDiagram[]` *(más recientes primero)* |
| `get_saved_diagram` | `{ id: string }` | `SavedDiagram` |
| `create_saved_diagram` | `{ draft: SavedDiagramDraft }` | `SavedDiagram` |
| `update_saved_diagram` | `{ id: string; patch: Partial<SavedDiagramDraft> }` | `SavedDiagram` *(autoguardado: tablas, posiciones, vista, zoom o nombre)* |
| `delete_saved_diagram` | `{ id: string }` | `null` |
| `set_language` | `{ language: 'es' \| 'en' }` | `null` *(idioma de la interfaz, para los agentes, los avisos y el menú de macOS)* |
| `set_unsaved_changes` | `{ unsaved: boolean }` | `null` *(esta ventana tiene filas sin guardar: se pregunta antes de salir)* |
| `has_running_queries` | — | `boolean` *(consultas o exportaciones en marcha en alguna ventana; antes de reiniciar para actualizar)* |
| `has_unsaved_changes` | — | `boolean` *(alguna ventana las tiene; antes de reiniciar para actualizar)* |
| `app_info` | — | `{ name; version; os; arch }` *(Ajustes › Acerca de)* |

### Tipos

```ts
type DbEngine =
  | 'postgres' | 'cockroachdb' | 'redshift' | 'mysql' | 'mariadb' | 'tidb' | 'mssql' | 'oracle'
  | 'clickhouse' | 'snowflake' | 'bigquery' | 'firebird' | 'sqlite' | 'duckdb' | 'libsql'
type ConnectionColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray'
type FieldValue = string | number | boolean

interface Connection {
  id: string; name: string; engine: DbEngine; color: ConnectionColor; folder: string
  host: string; port: number; database: string; user: string
  filePath: string                // motores de archivo (SQLite, DuckDB)
  authMethod: string              // id del método del motor: password, aws-iam, ntlm, azure-ad-password, key-pair…
  params: Record<string, FieldValue>  // 'auth.region', 'opt.instance', 'opt.connectBy'… (los define el motor)
  savedSecrets: string[]          // nombres de secretos en el llavero ('password', 'sshPassphrase', 'token'…); NUNCA el valor
  ssl: { mode: string; caPath: string; certPath: string; keyPath: string; rejectUnauthorized: boolean }
  ssh: { enabled: boolean; host: string; port: number; user: string; authMethod: 'password' | 'key' | 'agent'; keyPath: string }
  readOnly: boolean
  environment: 'development' | 'testing' | 'staging' | 'production'  // sin él: rojo o carpeta «Producción» → production
  connectTimeoutSec: number; queryTimeoutSec: number  // queryTimeoutSec 0 = el de Ajustes
  createdAt: string; lastUsedAt: string | null   // ISO 8601
}

interface ConnectionDraft extends Omit<Connection, 'id' | 'createdAt' | 'lastUsedAt'> {
  id?: string
  secrets: Record<string, string> // secretos escritos: password, sshPassword, sshPassphrase, token, clientSecret…
  saveSecrets: boolean            // false = no guardarlos en el llavero (se piden al conectar)
}

type TestConnectionResult =
  | { ok: true; latencyMs: number; serverVersion: string }
  | { ok: false; message: string }

interface DatabaseInfo { name: string }
interface SchemaInfo { name: string }

type TableKind = 'table' | 'view' | 'materialized_view'
interface TableSummary { schema: string; name: string; kind: TableKind; estimatedRows: number; sizeBytes: number; comment?: string }
interface ColumnInfo {
  name: string; dataType: string; nullable: boolean; defaultValue?: string; isPrimaryKey: boolean
  foreignKey?: { schema: string; table: string; column: string }; comment?: string
}
interface IndexInfo { name: string; columns: string[]; isUnique: boolean; isPrimary: boolean; method: string }
interface RelationInfo { fromTable: string; fromColumn: string; toTable: string; toColumn: string; constraintName: string } // tablas "schema.tabla"
interface FunctionSummary { schema: string; name: string; returnType: string; arguments: string }
interface TableDetails { summary: TableSummary; columns: ColumnInfo[]; indexes: IndexInfo[]; relationsOut: RelationInfo[]; relationsIn: RelationInfo[] }

interface RunQueryRequest {
  runId: string                   // lo genera el cliente para poder cancelar
  connectionId: string; database: string; sql: string
  limit: number | null            // null = sin límite
  offset?: number                 // paginación de "Cargar más"
  timeoutSec?: number             // tiempo máximo: el de la conexión o el de Ajustes
}
interface ColumnMeta { name: string; dataType: string }
interface QueryResult {
  columns: ColumnMeta[]; rows: unknown[][]   // filas posicionales, alineadas con `columns`
  rowsAffected: number | null                // sentencias sin filas (UPDATE…)
  durationMs: number; truncated: boolean; statement: string
  messages?: DbMessage[]                     // avisos del servidor (ver docs/arquitectura/backend.md)
}
interface RunQueryResponse { runId: string; results: QueryResult[] }  // un resultado por sentencia
interface QueryError { message: string; line?: number; position?: number; code?: string; db?: DbMessage; notices?: DbMessage[] }

type FilterOperator = '=' | '<>' | '>' | '<' | '>=' | '<=' | 'LIKE' | 'ILIKE' | 'IN' | 'NOT IN' | 'IS NULL' | 'IS NOT NULL' | 'BETWEEN'
interface TableFilter { id: string; column: string; operator: FilterOperator; value: string; value2?: string }
interface TableDataRequest {
  runId: string
  connectionId: string; database: string; schema: string; table: string
  filters: TableFilter[]          // se combinan con AND
  rawWhere: string | null         // si existe, sustituye a `filters`
  orderBy: { column: string; direction: 'asc' | 'desc' } | null
  limit: number; offset: number
}
interface CountRowsRequest { runId: string; connectionId: string; database: string; schema: string; table: string; filters: TableFilter[]; rawWhere: string | null; all: boolean }
interface RowTotal { rows: number; kind: 'exact' | 'estimate' | 'moreThan' }  // moreThan: hay más de `rows` (0: no dio tiempo a saberlo)
interface TableDataResponse { result: QueryResult; exportStatement?: string }  // sin paginar, para exportar

interface QueryHistoryEntry {
  id: string; sql: string; connectionId: string; connectionName: string; connectionColor: ConnectionColor
  database: string; executedAt: string; durationMs: number
  status: 'success' | 'error' | 'cancelled'; rowCount?: number; errorMessage?: string
}
interface ErColumn { name: string; dataType: string; nullable: boolean; isPrimaryKey: boolean; isForeignKey: boolean }
interface ErTable { id: string; schema: string; name: string; kind: TableKind; estimatedRows: number; columns: ErColumn[] }
interface ErRelation { id: string; constraintName: string; fromTable: string; fromColumn: string; toTable: string; toColumn: string; columns: { from: string; to: string }[]; nullable: boolean; unique: boolean }   // una por clave foránea; columns: todas las de la clave (fromColumn y toColumn son la primera). unique: la FK tiene UNIQUE o es PK → 1 a 1
interface SchemaGraph { tables: ErTable[]; relations: ErRelation[] }   // fromTable = hija (FK), toTable = padre (PK)
type ErPositions = Record<string, { x: number; y: number }>

interface SavedDiagram {
  id: string
  name: string
  connectionId: string
  database: string
  schema: string
  tables: string[]            // "schema.tabla" incluidas
  positions: ErPositions
  view: { direction: 'RIGHT' | 'DOWN'; mode: 'all' | 'keys' | 'tables'; depth: 0 | 1 | 2 }
  viewport?: { x: number; y: number; zoom: number }
  createdAt: string           // ISO 8601
  updatedAt: string
}
type SavedDiagramDraft = Omit<SavedDiagram, 'id' | 'createdAt' | 'updatedAt'>
interface SavedQuery { id: string; name: string; description?: string; sql: string; folder: string; connectionId?: string; createdAt: string; updatedAt: string }
type SavedQueryDraft = Pick<SavedQuery, 'name' | 'sql' | 'folder'> & Partial<Pick<SavedQuery, 'description' | 'connectionId'>>
```

### Notas para el backend

- **Solo lectura:** el frontend bloquea las sentencias de escritura en conexiones `readOnly`
  (`query-editor/utils/readOnlyGuard.ts`) y el backend lo impone en la conexión.
- **Modo producción seguro** (`query-editor/utils/riskGuard.ts`): DELETE/UPDATE sin WHERE, TRUNCATE y DROP piden
  confirmación en cualquier entorno; en `production` cualquier escritura. En `production` y `staging`, antes de
  ejecutar una sola consulta se pide `estimate_query` (máx. 3 s; si falla, se ejecuta sin aviso) y se avisa si
  recorrerá más filas que el umbral de Ajustes.
- **Agentes de IA** (`modules/agents/`): `useAgentRequests` (montado en `App`) recoge en la ventana `main` lo que
  piden los agentes y los enlaces `nodidb://` y lo abre donde toca: en esta ventana si tiene la conexión (o
  ninguna, conectando), en la ventana que la tenga, o en una ventana nueva. Ajustes → Agentes de IA
  (`settings/components/AgentsSection.tsx`) activa el servidor y da la configuración para copiar.
- **Edición de filas** (`modules/editing/`): la rejilla edita con doble clic, Enter o F2 (Esc cancela, Tab pasa a la
  siguiente celda, «NULL» deja la celda vacía si la columna lo admite). Se pueden cambiar varias filas antes de
  guardar: sus celdas se marcan y la barra flotante ofrece «Guardar todo» (⌘S) y «Descartar todo»; el menú de una
  fila permite descartar solo la suya. «Añadir fila» (barra de filtros o menú) agrega una fila nueva al final, en
  verde, con DEFAULT u «obligatorio» en lo que falta; «Borrar fila» (menú o ⌘⌫ sobre la selección) la marca en rojo
  tachada y se borra al guardar. Todo va en un solo guardado; tras añadir o borrar se vuelve a leer la página. Cada
  celda usa el editor de su columna (`get_table_access.columns`): casilla para booleanos, selector para ENUM/CHECK,
  calendario con hora para fechas (escribe con el mismo formato con el que llegó el valor), editor amplio para JSON
  (formatear, compactar, ⌘↵ aplica), lista de valores de la tabla referenciada para claves foráneas (busca por la
  clave y por una columna descriptiva) y validación de números; vacío en una columna que no es de texto guarda NULL. Las columnas de
  contraseñas se pintan con `--cell-secret` y un candado. Antes de escribir se pide `update_rows` con `dryRun` para
  tener las sentencias exactas (confirmación en producción e historial). Se guarda todo en una transacción; si falla,
  la fila culpable se marca en rojo y los cambios siguen intactos. Cerrar una pestaña o la ventana con cambios sin
  guardar pide confirmación.
- **Cancelar:** `cancel_query` recibe el `runId` de una ejecución en curso. La promesa de `run_query`
  puede rechazarse o resolverse después: el frontend ignora el resultado de ejecuciones canceladas.
- **Latencias simuladas:** por defecto 200–600 ms; cada mock puede fijar la suya con
  `registerMock(cmd, fn, { latency: [min, max] })`.

## Estilos del diagrama ER

Cada estilo es una carpeta en `modules/er-diagram/themes/<id>/` que exporta un `DiagramTheme` (`themes/types.ts`):
tabla (`Table`), marcadores SVG de las líneas (`Markers`), cómo es cada línea (`edge`), trazo propio opcional (`Underlay`),
leyenda, fondo, clase CSS del lienzo y alto extra de las tablas (lo usa el layout).

Para añadir uno:

1. `settings`: añadir el id a `ErTheme`, su ficha en `ER_THEMES` y su miniatura en `ErThemeThumbs`.
2. `er-diagram/themes/<id>/`: la definición y sus componentes; registrarla en `themes/registry.ts`.
3. `src/styles/er-imitations.css`: la clase `.er-theme-<id>` y sus colores fijos (`--<id>-*`), si el lienzo tiene colores propios.

Los `Record<ErTheme, …>` hacen que TypeScript avise si falta alguna pieza.

## Temas de color

Los colores viven en `src/styles/` y la app solo los usa mediante variables:

- `themes/<id>.css`: la paleta de cada tema con el selector `[data-theme='<id>']` (`nodidb-light` también es la base).
- `tokens.css`: tokens **derivados** (rejilla, conexión, diagrama, editor, sombras), calculados a partir de la paleta;
  un tema puede redefinir cualquiera. También los **fijos** (`--on-solid`, `--window-close`).
- `tailwind.css`: el puente a las clases de Tailwind. `base.css`, `vendors.css` (sonner, React Flow) y
  `er-imitations.css` (estilos SSMS y MySQL, fijos a propósito) completan el conjunto; `index.css` solo importa.

`context/theme/` aplica el tema: `ThemeContext` pone `data-theme` en `<html>` (y `index.html` lo hace antes de pintar),
`themes.registry.ts` es el catálogo (15 temas: 10 oscuros y 5 claros) y `themeTokens.ts` la lista de tokens obligatorios.
La preferencia (`themePreference.ts`) es un tema concreto o «Sistema», que alterna un tema oscuro y uno claro
preferidos, como en VS Code; las versiones antiguas guardaban `dark`/`light` y se migran a los temas NodiDB.
Se elige en Ajustes › Apariencia (un botón con el tema actual), en el icono de la barra de título y con el comando
«Tema de color: elegir…». Todos abren `ThemePicker`, que imita el selector de VS Code: buscador arriba, grupos
(automático, temas oscuros, temas claros), las flechas aplican el tema al momento (vista previa), Intro lo guarda y
Esc lo descarta. Monaco no entiende variables:
`utils/monaco/defineThemes.ts` lee los colores del CSS de cada tema y registra en Monaco un tema con el mismo id.
Un elemento con `data-theme` usa ese tema dentro de él (muestras de color del selector, diagrama forzado a claro).

Para añadir un tema:

1. `src/styles/themes/<id>.css` con todos los tokens de `REQUIRED_THEME_TOKENS` y su `color-scheme`.
2. Su `@import` en `src/styles/index.css` y su ficha en `THEMES` (`themes.registry.ts`).
3. `pnpm test`: `themes.test.ts` falla si falta un token, el import o el contraste AA.

**Zoom de la ventana** (como `window.zoomLevel` de VS Code): Ctrl + / Ctrl − / Ctrl 0 (⌘ en Mac), los comandos
«Vista: acercar/alejar/restablecer zoom» y Ajustes › Apariencia. Es el ajuste `zoomLevel` (cada nivel ×1,2, de −3 a
+5), compartido por todas las ventanas; `settings/hooks/useWindowZoom.ts` lo aplica con el zoom del propio visor
(`setWindowZoom` en `context/window/platformWindow.ts`; permiso `core:webview:allow-set-webview-zoom`). Fuera del
100 % la barra de estado muestra el porcentaje y, al pulsarlo, vuelve al 100 %.

Excepciones a propósito: los colores de marca de cada motor (en su definición) y los estilos de diagrama que imitan
SSMS y MySQL Workbench. Sus colores también están en variables, pero no cambian con el tema.

## Motores de base de datos y conexiones

Cada motor es una **estrategia** en `modules/connections/engines/definitions/<id>.ts` (función que devuelve su `EngineDefinition`):
campos de la sección Servidor, métodos de autenticación con sus campos, modos SSL, si admite SSH,
opciones avanzadas, URL de conexión, dialecto SQL y esquema por defecto. El formulario se dibuja a
partir de esa descripción; ningún componente pregunta `engine === 'x'`.

Añadir un motor:

1. Añade su id a `DatabaseEngine` (`context/connection/connection.types.ts`).
2. Crea `engines/definitions/<id>.ts` reutilizando `engines/shared/` (campos, `passwordAuth`, `awsIamAuth`, `azureAuths`, `kerberosAuth`, modos SSL).
3. Regístralo en `engines/registry.ts` (TypeScript avisa si falta).

Los demás módulos usan `getEngine(id)` (API pública) para el dialecto, el esquema por defecto o si la conexión tiene una sola base.

**Ventanas.** Cada ventana tiene una conexión. Sin conexión solo se ve la pantalla de conexiones.
La conexión de la ventana va en la URL (`?connection=<id>`): una ventana nueva o una recarga conecta sola.
Los stores con estado de trabajo (pestañas, consultas, explorador) se guardan **por conexión** con
`connectionScopedStorage` (`context/connection/connectionScope.ts`): al cambiar de conexión se cierran
las pestañas de la anterior (quedan guardadas) y se cargan las de la nueva; dos ventanas no se pisan.
Una conexión solo se abre en una ventana: `context/window/windowRegistry.ts` pregunta a las demás por
`BroadcastChannel` y, si otra ya la tiene, la trae al frente. En Tauri las ventanas se crean con
`WebviewWindow` (permisos `core:webview:allow-create-webview-window` y `core:window:allow-set-focus`, `core:window:allow-set-title`).
