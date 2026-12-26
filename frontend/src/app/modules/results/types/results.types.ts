export interface GridColumn {
  name: string
  dataType: string
  /** Clave primaria: su valor se pinta en ámbar, como la llave del explorador. */
  isPrimaryKey?: boolean
  /** FK: el valor permite abrir la fila referenciada en la tabla padre. */
  foreignKey?: { schema: string; table: string; column: string }
}

export interface TabularData {
  columns: GridColumn[]
  rows: unknown[][]
}

export interface CellPos {
  row: number
  col: number
}

/** Rango rectangular normalizado (índices de fila visible y columna visible). */
export interface CellRange {
  r1: number
  r2: number
  c1: number
  c2: number
}

export type ExportFormat = 'csv' | 'json' | 'markdown' | 'insert' | 'tsv' | 'tsvHeader'

/** Formatos de «Exportar» a archivo (el resultado completo, leído por el backend). */
export type FileExportFormat = 'csv' | 'tsv' | 'json' | 'sql' | 'xlsx' | 'markdown'

/** Qué exportar: la sentencia se vuelve a ejecutar (en solo lectura) para leer todas las filas. */
export interface ExportSource {
  connectionId?: string
  database: string
  /** UNA sentencia que devuelva filas. */
  sql: string
  /** Tabla de destino de los INSERT, por partes (`['public', 'orders']`). */
  table: string[]
  /** Base del nombre del archivo propuesto. */
  baseName: string
  /** Filas ya cargadas: fuera de la app de escritorio se exportan solo estas. */
  loaded: TabularData
}

/** `pending`: columna sin rellenar de una fila nueva (DEFAULT u obligatoria). */
export type CellKind = 'null' | 'number' | 'boolean' | 'date' | 'json' | 'binary' | 'text' | 'pending'

export interface FormattedCell {
  kind: CellKind
  text: string
  align: 'left' | 'right'
  /** Para booleanos. */
  bool?: boolean
}

/** Orden aplicado por el consumidor (p. ej. ORDER BY en el visor de tablas). */
export interface SortSpec {
  column: string
  direction: 'asc' | 'desc'
}

export interface ServerSort {
  value: SortSpec | null
  onChange: (sort: SortSpec | null) => void
}

export type CellFilterOperator = '=' | '<>' | 'IS NULL' | 'IS NOT NULL'

/** Petición de filtro desde una celda (la atiende el consumidor, p. ej. el visor de tablas). */
export interface CellFilterRequest {
  column: string
  operator: CellFilterOperator
  value: string
}

/** Filtro de celda aplicado en el cliente (resultados de consulta). */
export interface ClientCellFilter {
  id: string
  columnId: string
  operator: CellFilterOperator
  value: unknown
}

export interface SelectionStats {
  /** Celdas seleccionadas. */
  count: number
  /** Presente solo si la selección contiene números. Un mínimo o máximo entero que no cabe en un número va exacto. */
  numeric: { n: number; sum: number; avg: number; min: number | bigint; max: number | bigint } | null
}

/**
 * Edición de celdas (visor de tablas). Las filas que recibe la rejilla ya traen los valores sin guardar;
 * aquí solo se dice qué se puede editar y qué está cambiado. Índices: fila y columna originales.
 */
export interface GridEditing {
  /** ¿Se puede editar esta celda ahora? (columna de solo lectura, guardando…). */
  canEdit: (row: number, column: number) => boolean
  /** Se intentó editar una celda que no se puede: el consumidor explica por qué. */
  onBlocked: (row: number, column: number) => void
  /** Nuevo valor de una celda: texto o null (NULL). */
  onEdit: (row: number, column: number, value: string | null) => void
  /** Filas con cambios sin guardar → sus columnas cambiadas. */
  dirty: ReadonlyMap<number, ReadonlySet<number>>
  /** Fila cuyo guardado falló (se marca en rojo). */
  errorRow?: number
  /** Editor de cada columna (selector, fecha, número…). Sin dato: texto libre. */
  inputOf?: (column: number) => CellInput | undefined
  /** Descarta los cambios de una fila (menú contextual). */
  onDiscardRow?: (row: number) => void
  /** ⌘S / Ctrl+S dentro del editor de celda: guarda (después de aplicar lo escrito). */
  onSave?: () => void
  /** Filas nuevas (sin guardar) y marcadas para borrar. */
  rowStates?: ReadonlyMap<number, RowState>
  /** Añade una fila nueva al final (solo si la tabla lo admite). */
  onAddRow?: () => void
  /** Marca estas filas para borrar al guardar (las nuevas se quitan sin más). */
  onDeleteRows?: (rows: number[]) => void
  /** Fila recién añadida: la rejilla la enfoca y empieza a editarla (`at` cambia con cada petición). */
  focusRow?: { row: number; at: number }
}

/** Estado de una fila con cambios estructurales sin guardar. */
export type RowState = 'new' | 'deleted'

export type CellInputKind = 'text' | 'number' | 'boolean' | 'enum' | 'date' | 'time' | 'date_time' | 'date_time_tz' | 'json'

/** Cómo se edita una columna. */
export interface CellInput {
  kind: CellInputKind
  nullable: boolean
  /** Valores permitidos (enum y booleano). */
  options?: string[]
  /** Clave foránea: valores de la tabla referenciada que encajan con lo escrito (lista para elegir). */
  lookup?: (search: string) => Promise<LookupOption[]>
  /** Tabla referenciada, para explicar la lista («clientes.id»). */
  lookupLabel?: string
}

/** Un valor posible de una clave foránea y cómo reconocerlo (otra columna de esa fila). */
export interface LookupOption {
  value: string
  label?: string
}

/** Celda en edición: texto actual y si es NULL. */
export interface CellDraft {
  text: string
  isNull: boolean
}
