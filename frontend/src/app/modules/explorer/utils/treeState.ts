import type { ExplorerNode } from '../types/explorer.types'
import type { TreeRow, TreeState } from '../types/tree.types'
import { schemaId } from './nodeIds'
import type { LoadedChildren } from './treeBuilders'

export const emptyTree = (): TreeState => ({
  nodes: {}, childIds: {}, loading: {}, errors: {}, databases: [], database: null, schema: null,
  selectedId: null, ready: false, initError: null,
})

const omit = <T,>(rec: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _dropped, ...rest } = rec
  void _dropped
  return rest
}

export const startLoading = (t: TreeState, id: string): TreeState => ({
  ...t, loading: { ...t.loading, [id]: true }, errors: omit(t.errors, id),
})

export const failLoading = (t: TreeState, id: string, message: string): TreeState => ({
  ...t, loading: omit(t.loading, id), errors: { ...t.errors, [id]: message },
})

export function attachChildren(t: TreeState, parentId: string, loaded: LoadedChildren): TreeState {
  const nodes = { ...t.nodes }
  const childIds = { ...t.childIds, [parentId]: loaded.direct.map((n) => n.id) }
  for (const n of loaded.direct) nodes[n.id] = n
  for (const [folder, items] of Object.entries(loaded.nested)) {
    childIds[folder] = items.map((n) => n.id)
    for (const n of items) nodes[n.id] = n
  }
  nodes[parentId] = { ...nodes[parentId], isLoaded: true }
  return { ...t, nodes, childIds, loading: omit(t.loading, parentId) }
}

/** Elimina todos los descendientes de un nodo y lo marca como no cargado. */
export function resetSubtree(t: TreeState, id: string): TreeState {
  const nodes = { ...t.nodes }
  const childIds = { ...t.childIds }
  const stack = [...(childIds[id] ?? [])]
  while (stack.length) {
    const cur = stack.pop()!
    stack.push(...(childIds[cur] ?? []))
    delete nodes[cur]
    delete childIds[cur]
  }
  delete childIds[id]
  if (nodes[id]) nodes[id] = { ...nodes[id], isLoaded: false }
  return { ...t, nodes, childIds, errors: omit(t.errors, id), selectedId: nodes[t.selectedId ?? ''] ? t.selectedId : id }
}

export function flattenTree(t: TreeState, expanded: string[]): TreeRow[] {
  const open = new Set(expanded)
  const rows: TreeRow[] = []
  const walk = (node: ExplorerNode, depth: number) => {
    const isOpen = open.has(node.id)
    rows.push({ kind: 'node', node, depth, expanded: isOpen, loading: Boolean(t.loading[node.id]) })
    if (!isOpen) return
    const error = t.errors[node.id]
    if (error) rows.push({ kind: 'error', parentId: node.id, depth: depth + 1, message: error })
    for (const cid of t.childIds[node.id] ?? []) if (t.nodes[cid]) walk(t.nodes[cid], depth + 1)
  }
  // Base de datos y esquema se eligen en los selectores: el árbol empieza en el contenido del esquema.
  const root = t.database && t.schema ? t.nodes[schemaId(t.database, t.schema)] : undefined
  if (root && t.errors[root.id]) rows.push({ kind: 'error', parentId: root.id, depth: 0, message: t.errors[root.id] })
  if (root) for (const cid of t.childIds[root.id] ?? []) if (t.nodes[cid]) walk(t.nodes[cid], 0)
  return rows
}
