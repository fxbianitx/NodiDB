import {
  HEADER_HEIGHT,
  MAX_VISIBLE_COLUMNS,
  MORE_ROW_HEIGHT,
  NODE_PADDING_BOTTOM,
  NODE_WIDTH,
  ROW_HEIGHT,
} from '../constants/er.constants'
import { backRelations } from './cycles'
import type { ErColumn, ErDepth, ErNodeData, ErRelation, ErTable, ErViewOptions, SchemaGraph } from '../types/er.types'

export interface VisibleNode {
  id: string
  data: ErNodeData
  width: number
  height: number
}

export interface VisibleGraph {
  nodes: VisibleNode[]
  relations: ErRelation[]
  /** Relaciones que cierran un ciclo: se dibujan del lado izquierdo del padre al derecho de la hija. */
  reversed: ReadonlySet<string>
}

/** Tablas a `depth` saltos de la tabla foco (en ambos sentidos de la relación); depth 0 = todas las alcanzables. */
export function neighborhood(relations: ErRelation[], focusId: string, depth: ErDepth): Set<string> {
  const seen = new Set([focusId])
  let frontier = [focusId]
  for (let level = 0; frontier.length && (depth === 0 || level < depth); level++) {
    const next: string[] = []
    for (const r of relations) {
      for (const [a, b] of [[r.fromTable, r.toTable], [r.toTable, r.fromTable]]) {
        if (frontier.includes(a) && !seen.has(b)) {
          seen.add(b)
          next.push(b)
        }
      }
    }
    frontier = next
  }
  return seen
}

/** Columnas que se dibujan según el modo; las que tienen relación nunca se pliegan. */
function pickColumns(table: ErTable, mode: ErViewOptions['mode'], linked: Set<string>, expanded: boolean) {
  if (mode === 'tables') return { columns: [] as ErColumn[], hiddenCount: 0, canCollapse: false }
  const candidates = mode === 'keys' ? table.columns.filter((c) => c.isPrimaryKey || c.isForeignKey) : table.columns
  const long = candidates.length > MAX_VISIBLE_COLUMNS
  if (expanded || !long) return { columns: candidates, hiddenCount: 0, canCollapse: expanded && long }
  const columns = candidates.filter((c, i) => i < MAX_VISIBLE_COLUMNS || linked.has(c.name))
  return { columns, hiddenCount: candidates.length - columns.length, canCollapse: false }
}

/** Alto de una tabla; extraBottom = espacio que añade el estilo (p. ej. la fila vacía de SQL Server). */
export const nodeHeight = (rows: number, toggleRow: boolean, extraBottom = 0): number =>
  HEADER_HEIGHT + (rows > 0 ? rows * ROW_HEIGHT + NODE_PADDING_BOTTOM + extraBottom : 0) + (toggleRow ? MORE_ROW_HEIGHT : 0)

/** Subgrafo visible (foco y profundidad) con el tamaño final de cada tabla para el layout. */
export function buildVisibleGraph(
  graph: SchemaGraph,
  options: ErViewOptions,
  expanded: ReadonlySet<string>,
  focusTable?: string,
  extraBottom = 0,
): VisibleGraph {
  const focusId = focusTable ? graph.tables.find((t) => t.name === focusTable)?.id : undefined
  const keep = focusId ? neighborhood(graph.relations, focusId, options.depth) : null
  const tables = keep ? graph.tables.filter((t) => keep.has(t.id)) : graph.tables
  const ids = new Set(tables.map((t) => t.id))
  const relations = graph.relations.filter((r) => ids.has(r.fromTable) && ids.has(r.toTable))

  const nodes = tables.map((table): VisibleNode => {
    const linked = new Set(
      relations.flatMap((r) => [
        ...(r.fromTable === table.id ? r.columns.map((c) => c.from) : []),
        ...(r.toTable === table.id ? r.columns.map((c) => c.to) : []),
      ]),
    )
    const { columns, hiddenCount, canCollapse } = pickColumns(table, options.mode, linked, expanded.has(table.id))
    return {
      id: table.id,
      width: NODE_WIDTH,
      height: nodeHeight(columns.length, hiddenCount > 0 || canCollapse, extraBottom),
      data: {
        table,
        columns,
        hiddenCount,
        canCollapse,
        linkedColumns: [...linked].filter((c) => columns.some((col) => col.name === c)),
        direction: options.direction,
        mode: options.mode,
      },
    }
  })
  return { nodes, relations, reversed: backRelations(relations) }
}

/** Fila (0..n) de una columna visible, o -1 si está plegada o el modo no muestra columnas. */
export const columnRow = (data: ErNodeData, column: string): number => data.columns.findIndex((c) => c.name === column)
