import type { DbMessage } from '@/app/api'
import type { ConnectionColor } from '@/app/context/connection/connection.types'

export interface CursorPosition {
  line: number
  column: number
}

export interface QueryTabState {
  tabId: string
  sql: string
  connectionId?: string
  database?: string
  cursor: CursorPosition
  selection?: string
  /** null = sin límite. */
  rowLimit: number | null
  savedQueryId?: string
  /** SQL en el momento de guardar (para detectar cambios). */
  savedSql?: string
}

export type QueryRunStatus = 'idle' | 'running' | 'success' | 'error' | 'cancelled'

export interface ColumnMeta {
  name: string
  dataType: string
}

export interface QueryResult {
  columns: ColumnMeta[]
  rows: unknown[][]
  rowsAffected: number | null
  durationMs: number
  truncated: boolean
  statement: string
  /** Advertencias y avisos del motor durante la sentencia. */
  messages?: DbMessage[]
}

export interface QueryError {
  message: string
  line?: number
  position?: number
  code?: string
  /** Mensaje estructurado del motor. */
  db?: DbMessage
  /** Avisos emitidos antes del error. */
  notices?: DbMessage[]
}

export interface QueryRun {
  runId: string
  tabId: string
  sql: string
  status: QueryRunStatus
  startedAt: number
  durationMs?: number
  results: QueryResult[]
  error?: QueryError
  connectionId?: string
  connectionName?: string
  connectionColor?: ConnectionColor
  database?: string
  limit?: number | null
}

/** Entrada ligera del registro de ejecuciones (sin filas). */
export interface RunLogEntry {
  runId: string
  sql: string
  status: QueryRunStatus
  startedAt: number
  durationMs?: number
  error?: QueryError
  results: { statement: string; rowCount: number; hasColumns: boolean; rowsAffected: number | null; durationMs: number; messages?: DbMessage[] }[]
}

export interface RunQueryRequest {
  runId: string
  connectionId: string
  database: string
  sql: string
  limit: number | null
  /** Filas a saltar (paginación de "Cargar más"). */
  offset?: number
  /** Tiempo máximo de consulta (ajustes). */
  timeoutSec?: number
}

export interface RunQueryResponse {
  runId: string
  results: QueryResult[]
}

export interface StatementRange {
  text: string
  /** Offsets en el SQL original (sin espacios sobrantes ni ";" final). */
  start: number
  end: number
}

export interface BlockedStatement {
  keyword: string
  statement: string
}

export type RunMode = 'all' | 'selection' | 'current' | 'explain'

/** Tabla que el plan recorre entera (sin índice) y sus filas estimadas. */
export interface FullScan {
  table: string
  rows: number
}

/** Estimación del plan (EXPLAIN, sin ejecutar). `null` si el motor no la da. */
export interface QueryEstimate {
  scannedRows: number
  fullScans: FullScan[]
}
