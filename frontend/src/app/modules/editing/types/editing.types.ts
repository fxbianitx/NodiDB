import type { ColumnMeta } from '@/app/modules/query-editor'

/** Contrato con `backend/src/modules/editing/dtos.rs`. */
export type AccessReason =
  | 'read_only_setting'
  | 'read_only_server'
  | 'replica'
  | 'read_only_file'
  | 'not_a_table'
  | 'no_primary_key'
  | 'unsupported_key'
  | 'no_privileges'
  | 'unsupported'

export interface ConnectionAccess {
  writable: boolean
  reason?: AccessReason
  /** Usuario con el que se inició sesión en el servidor (no en SQLite). */
  user?: string
}

/** Qué editor usa la celda (ver `input_kind` en el backend). */
export type InputKind = 'text' | 'number' | 'boolean' | 'enum' | 'date' | 'time' | 'date_time' | 'date_time_tz' | 'json'

export interface ColumnEdit {
  name: string
  input: InputKind
  nullable: boolean
  /** Valores permitidos (ENUM, CHECK `IN (…)` o los dos de un booleano). */
  options?: string[]
  /** Se puede dar su valor al añadir una fila (no generada, no IDENTITY de SQL Server, con permiso). */
  insertable: boolean
  /** Si no se da al añadir una fila, la base pone su valor (DEFAULT, autoincremento…). */
  hasDefault: boolean
}

export interface TableAccess {
  editable: boolean
  reason?: AccessReason
  keyColumns: string[]
  readOnlyColumns: string[]
  /** Editor de cada columna, en el orden de la tabla. */
  columns: ColumnEdit[]
  /** Se pueden añadir y borrar filas (permisos INSERT y DELETE). */
  canInsert: boolean
  canDelete: boolean
}

/** Cambios sin guardar de UNA fila. La fila se reconoce por su clave, no por su posición. */
export interface RowEdit {
  /** Valores de la clave primaria, tal como los mostró la tabla. */
  key: Record<string, unknown>
  /** Valor que tenía cada columna cambiada al cargarla (si en la base ya es otro, no se guarda). */
  original: Record<string, unknown>
  /** Texto escrito por el usuario o null (NULL). */
  changes: Record<string, string | null>
}

/** Fila nueva sin guardar: solo las columnas rellenadas (el resto toma su valor por defecto). */
export interface NewRow {
  /** Identificador local (la fila aún no tiene clave). */
  id: string
  values: Record<string, string | null>
}

/** Fila marcada para borrar, por su clave primaria. */
export interface RowDelete {
  key: Record<string, unknown>
}

/** Cambios sin guardar de una tabla. */
export interface TableEdits {
  updates: RowEdit[]
  inserts: NewRow[]
  deletes: RowDelete[]
}

export interface UpdateRowsRequest {
  database: string
  schema: string
  table: string
  /**
   * Todo se guarda en una transacción (todo o nada), en este orden: borrar, editar, añadir. Si algo falla,
   * `row` del error es su posición en `rows`, luego `inserts`, luego `deletes`.
   */
  rows: RowEdit[]
  inserts?: { values: Record<string, string | null> }[]
  deletes?: RowDelete[]
  /** Solo devuelve las sentencias, sin ejecutarlas. */
  dryRun?: boolean
}

export interface SavedRow {
  columns: ColumnMeta[]
  row: unknown[]
}

export interface UpdateRowsResult {
  /** Una sentencia por fila, en el orden en que se ejecutan. */
  statements: string[]
  /** Cada fila editada como quedó, en el orden de `rows`. */
  rows: SavedRow[]
  inserted: number
  deleted: number
  durationMs: number
}
