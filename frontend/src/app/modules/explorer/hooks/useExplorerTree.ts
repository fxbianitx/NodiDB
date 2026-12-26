import { useCallback, useEffect, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useExplorerStore } from '../state/explorerStore'
import { emptyTree, flattenTree } from '../utils/treeState'
import { changeDatabase, changeSchema, collapseAllNodes, initTree, loadChildren, refreshAll, refreshNode, schemasOf } from './loadTree'

interface Options {
  connectionId: string
  engine: string
  /** Base de datos de la conexión (se usa si no hay una guardada). */
  preferredDatabase?: string
}

const NO_EXPANDED: string[] = []

/** Árbol del explorador: nodos, expandir/colapsar, carga perezosa, refresco y memoria de expandidos. */
export function useExplorerTree({ connectionId, engine, preferredDatabase }: Options) {
  const tree = useExplorerStore((s) => s.trees[connectionId]) ?? emptyTree()
  const expanded = useExplorerStore((s) => s.expanded[connectionId]) ?? NO_EXPANDED
  const { setExpanded, updateTree } = useExplorerStore(
    useShallow((s) => ({ setExpanded: s.setExpanded, updateTree: s.updateTree })),
  )

  useEffect(() => {
    void initTree(connectionId, engine, preferredDatabase)
  }, [connectionId, engine, preferredDatabase])

  const rows = useMemo(() => flattenTree(tree, expanded), [tree, expanded])

  const select = useCallback(
    (id: string) => updateTree(connectionId, (t) => ({ ...t, selectedId: id })),
    [connectionId, updateTree],
  )

  const expand = useCallback(
    (id: string) => {
      const current = useExplorerStore.getState().expanded[connectionId] ?? []
      if (!current.includes(id)) setExpanded(connectionId, [...current, id])
      const node = useExplorerStore.getState().trees[connectionId]?.nodes[id]
      if (node && node.hasChildren && !node.isLoaded) void loadChildren(connectionId, id, engine)
    },
    [connectionId, engine, setExpanded],
  )

  const collapse = useCallback(
    (id: string) => {
      const current = useExplorerStore.getState().expanded[connectionId] ?? []
      setExpanded(connectionId, current.filter((x) => x !== id))
    },
    [connectionId, setExpanded],
  )

  const toggle = useCallback(
    (id: string) => ((useExplorerStore.getState().expanded[connectionId] ?? []).includes(id) ? collapse(id) : expand(id)),
    [connectionId, collapse, expand],
  )

  const collapseAll = useCallback(() => collapseAllNodes(connectionId), [connectionId])

  return {
    tree,
    rows,
    ready: tree.ready,
    initError: tree.initError,
    /** Ya cargó y no hay nada que enseñar. */
    empty: tree.ready && rows.length === 0 && Object.keys(tree.loading).length === 0,
    loading: !tree.ready && !tree.initError,
    database: tree.database,
    databases: tree.databases,
    schema: tree.schema,
    schemas: schemasOf(tree),
    selectedId: tree.selectedId,
    select,
    toggle,
    expand,
    collapse,
    collapseAll,
    retry: (id: string) => void loadChildren(connectionId, id, engine),
    refresh: (id: string) => void refreshNode(connectionId, id, engine),
    refreshAll: () => void refreshAll(connectionId, engine, preferredDatabase),
    selectDatabase: (db: string) => void changeDatabase(connectionId, db, engine),
    selectSchema: (schema: string) => void changeSchema(connectionId, schema, engine),
  }
}

export type ExplorerTreeApi = ReturnType<typeof useExplorerTree>
