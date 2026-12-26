import { useCallback, useMemo } from 'react'
import { useExplorerStore } from '../state/explorerStore'
import type { ColumnInfo, TableKind } from '../types/explorer.types'
import { emptyTree } from '../utils/treeState'
import { loadTableColumns, loadWholeCatalog } from './catalogLoader'

export interface CatalogTable {
  schema: string
  name: string
  kind: TableKind
  estimatedRows: number
}

export interface SchemaCatalogData {
  tables: CatalogTable[]
  /** Columnas conocidas por "schema.tabla" (solo tablas ya cargadas). */
  columns: Record<string, Pick<ColumnInfo, 'name' | 'dataType' | 'isPrimaryKey'>[]>
}

export interface SchemaCatalog extends SchemaCatalogData {
  /** Carga esquemas y tablas de la conexión sin tocar el árbol visible. */
  ensureLoaded: () => Promise<void>
  /** Carga las columnas de una tabla bajo demanda. */
  ensureColumns: (schema: string, table: string) => Promise<void>
  /** Lectura puntual del catálogo (para proveedores que no se re-renderizan). */
  getSnapshot: () => SchemaCatalogData
}

function buildCatalog(nodes: ReturnType<typeof emptyTree>['nodes']): SchemaCatalogData {
  const tables: CatalogTable[] = []
  const columns: SchemaCatalogData['columns'] = {}
  for (const n of Object.values(nodes)) {
    if ((n.type === 'table' || n.type === 'view') && n.meta.schema)
      tables.push({ schema: n.meta.schema, name: n.label, kind: n.meta.kind ?? 'table', estimatedRows: n.meta.estimatedRows ?? 0 })
    if (n.type === 'column' && n.parentId) {
      const parent = nodes[n.parentId]
      if (!parent?.meta.schema) continue
      const key = `${parent.meta.schema}.${parent.label}`
      ;(columns[key] ??= []).push({ name: n.label, dataType: n.meta.dataType ?? '', isPrimaryKey: Boolean(n.meta.isPrimaryKey) })
    }
  }
  return { tables, columns }
}

/** Todas las tablas y columnas conocidas de la conexión (para el autocompletado del editor). */
export function useSchemaCatalog(
  connectionId: string | null,
  options: { engine?: string; database?: string } = {},
): SchemaCatalog {
  const nodes = useExplorerStore((s) => (connectionId ? s.trees[connectionId]?.nodes : undefined))
  const data = useMemo(() => buildCatalog(nodes ?? emptyTree().nodes), [nodes])
  const engine = options.engine ?? 'postgres'

  const ensureLoaded = useCallback(
    () => (connectionId ? loadWholeCatalog(connectionId, engine, options.database) : Promise.resolve()),
    [connectionId, engine, options.database],
  )
  const ensureColumns = useCallback(
    (schema: string, table: string) => (connectionId ? loadTableColumns(connectionId, engine, schema, table) : Promise.resolve()),
    [connectionId, engine],
  )
  const getSnapshot = useCallback(
    () => buildCatalog((connectionId ? useExplorerStore.getState().trees[connectionId]?.nodes : undefined) ?? {}),
    [connectionId],
  )
  return { ...data, ensureLoaded, ensureColumns, getSnapshot }
}
