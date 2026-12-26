import { matchesText } from '@/app/utils/searchText'
import { useEffect, useMemo } from 'react'
import { useExplorerStore } from '../state/explorerStore'
import type { ExplorerNode } from '../types/explorer.types'
import { emptyTree } from '../utils/treeState'
import { loadChildren } from './loadTree'

/** Filtra tablas y vistas de todos los esquemas; al buscar carga los esquemas pendientes. */
export function useExplorerSearch(connectionId: string, engine: string) {
  const query = useExplorerStore((s) => s.query)
  const setQuery = useExplorerStore((s) => s.setQuery)
  const tree = useExplorerStore((s) => s.trees[connectionId]) ?? emptyTree()
  const active = query.trim().length > 0

  const nodes = useMemo(() => Object.values(tree.nodes), [tree.nodes])
  const pending = useMemo(
    () => nodes.filter((n) => (n.type === 'schema' || n.type === 'database') && !n.isLoaded && !tree.errors[n.id]),
    [nodes, tree.errors],
  )

  useEffect(() => {
    if (!active) return
    // Primero la base (para conocer los esquemas); después cada esquema.
    const db = pending.find((n) => n.type === 'database')
    const todo = db ? [db] : pending
    for (const n of todo) if (!tree.loading[n.id]) void loadChildren(connectionId, n.id, engine)
  }, [active, pending, tree.loading, connectionId, engine])

  const results = useMemo<ExplorerNode[]>(() => {
    if (!query.trim()) return []
    return nodes
      .filter((n) => (n.type === 'table' || n.type === 'view') && matchesText(n.label, query))
      .sort((x, y) => x.label.localeCompare(y.label))
  }, [nodes, query])

  const loading = active && (pending.length > 0 || Object.keys(tree.loading).length > 0)
  return { query, setQuery, active, results, loading }
}
