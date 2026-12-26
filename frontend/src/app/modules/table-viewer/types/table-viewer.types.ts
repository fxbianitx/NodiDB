import type { DbMessage } from '@/app/api'
import type { QueryResult } from '@/app/modules/query-editor'

export type TableSubTab = 'data' | 'structure' | 'relations' | 'ddl'

export type FilterOperator =
  | '=' | '<>' | '>' | '<' | '>=' | '<='
  | 'LIKE' | 'ILIKE' | 'IN' | 'NOT IN' | 'IS NULL' | 'IS NOT NULL' | 'BETWEEN'

export interface TableFilter {
  id: string
  column: string
  operator: FilterOperator
  value: string
  /** Segundo valor (solo BETWEEN). */
  value2?: string
}

/** Filtro con el que se abre una tabla: `columna = valor` (al seguir una FK) o varios (agente de IA, enlace nodidb://). */
export interface InitialFilter {
  column?: string
  value?: string
  filters?: Omit<TableFilter, 'id'>[]
  /** Condición SQL libre (agente de IA): se abre en el modo SQL del filtro, junto con `filters`. */
  rawWhere?: string
  /** Marca de tiempo: permite volver a aplicar el mismo filtro si se repite la acción. */
  at: number
}

export interface OrderBy {
  column: string
  direction: 'asc' | 'desc'
}

/** Identifica la tabla mostrada (payload de la pestaña). */
export interface TableViewerTarget {
  connectionId: string
  database: string
  schema: string
  table: string
}

export interface TableDataRequest extends TableViewerTarget {
  /** Para pararla con `cancel_query`. */
  runId: string
  filters: TableFilter[]
  rawWhere: string | null
  orderBy: OrderBy | null
  limit: number
  offset: number
}

export interface CountRowsRequest extends TableViewerTarget {
  runId: string
  filters: TableFilter[]
  rawWhere: string | null
  /** Contarlas todas, sin tope de filas ni de segundos. */
  all: boolean
}

/** `estimate`: la del catálogo del servidor. `moreThan`: hay más de `rows` (0: no dio tiempo a saberlo). */
export interface RowTotal {
  rows: number
  kind: 'exact' | 'estimate' | 'moreThan'
}

export interface TableDataResponse {
  result: QueryResult
  /** La misma consulta sin paginar (filtros y orden con los valores escritos): para exportar la tabla entera. */
  exportStatement?: string
}

export type ResourceStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface ResourceState<T> {
  status: ResourceStatus
  data: T | null
  /** Error estándar (de la base de datos o de la app). */
  error: DbMessage | null
}

export type FilterErrors = Record<string, string>
