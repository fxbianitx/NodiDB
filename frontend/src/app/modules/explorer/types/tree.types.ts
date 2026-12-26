import type { DbMessage } from '@/app/api'
import type { ExplorerNode, NodeType, TableKind } from './explorer.types'

/** Estado del árbol de una conexión. */
export interface TreeState {
  nodes: Record<string, ExplorerNode>
  childIds: Record<string, string[]>
  loading: Record<string, boolean>
  errors: Record<string, string>
  databases: string[]
  database: string | null
  /** Esquema que se muestra en el árbol (la búsqueda abarca todos). */
  schema: string | null
  selectedId: string | null
  ready: boolean
  initError: DbMessage | null
}

export type TreeRow =
  | { kind: 'node'; node: ExplorerNode; depth: number; expanded: boolean; loading: boolean }
  | { kind: 'error'; parentId: string; depth: number; message: string }

export type TableView = 'data' | 'structure' | 'ddl'

/** Identifica una tabla o vista para abrirla en el workspace. */
export interface TableTarget {
  connectionId: string
  database: string
  schema: string
  table: string
  kind: TableKind
}

/** Esquema (y tabla opcional) para abrir el diagrama ER. */
export interface DiagramTarget {
  connectionId: string
  database: string
  schema: string
  focusTable?: string
}

export type OpenableType = Extract<NodeType, 'table' | 'view'>
