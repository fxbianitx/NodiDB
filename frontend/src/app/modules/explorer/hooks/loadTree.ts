import { explain, toDbMessage } from '@/app/modules/db-messages'
import * as service from '../services/explorerService'
import { useExplorerStore } from '../state/explorerStore'
import type { ExplorerNode } from '../types/explorer.types'
import type { TreeState } from '../types/tree.types'
import { dbId, folderId, schemaId } from '../utils/nodeIds'
import {
  buildColumnNodes,
  buildDatabaseNode,
  buildSchemaContents,
  buildSchemaNodes,
  type LoadedChildren,
} from '../utils/treeBuilders'
import { attachChildren, emptyTree, failLoading, resetSubtree, startLoading } from '../utils/treeState'

/** Lógica de carga perezosa del árbol (funciones puras sobre el store; las usan los hooks). */
const store = () => useExplorerStore.getState()
/** Error de un nodo, en una línea: qué pasó y el texto del motor. */
const message = (e: unknown) => {
  const m = toDbMessage(e)
  return `${explain(m).title}: ${m.message}`
}

async function fetchChildren(conn: string, node: ExplorerNode, database: string, engine: string): Promise<LoadedChildren> {
  const schema = node.meta.schema ?? ''
  switch (node.type) {
    case 'database':
      return buildSchemaNodes(database, await service.listSchemas(conn, database, engine))
    case 'schema': {
      const [tables, functions] = await Promise.all([
        service.listTables(conn, database, schema),
        service.listFunctions(conn, database, schema),
      ])
      return buildSchemaContents(database, schema, tables, functions)
    }
    case 'table':
    case 'view':
      return buildColumnNodes(node, await service.listColumns(conn, database, schema, node.label))
    default:
      return { direct: [], nested: {} }
  }
}

export async function loadChildren(conn: string, nodeId: string, engine: string): Promise<void> {
  const tree = store().trees[conn]
  const node = tree?.nodes[nodeId]
  if (!tree || !node || !tree.database || tree.loading[nodeId]) return
  store().updateTree(conn, (t) => startLoading(t, nodeId))
  try {
    const loaded = await fetchChildren(conn, node, tree.database, engine)
    store().updateTree(conn, (t) => (t.nodes[nodeId] ? attachChildren(t, nodeId, loaded) : t))
  } catch (e) {
    store().updateTree(conn, (t) => failLoading(t, nodeId, message(e)))
  }
}

/** Carga los nodos expandidos (persistidos) que aún no tienen hijos, nivel a nivel. */
export async function restoreExpanded(conn: string, engine: string): Promise<void> {
  for (let pass = 0; pass < 6; pass++) {
    const tree = store().trees[conn]
    const pending = (store().expanded[conn] ?? []).filter((id) => {
      const n = tree?.nodes[id]
      return n && n.hasChildren && !n.isLoaded && !tree.loading[id] && !tree.errors[id]
    })
    if (pending.length === 0) return
    await Promise.all(pending.map((id) => loadChildren(conn, id, engine)))
  }
}

function setRoot(conn: string, database: string) {
  const root = buildDatabaseNode(database)
  store().updateTree(conn, (t) => ({ ...t, database, nodes: { [root.id]: root }, childIds: {}, selectedId: root.id }))
  const expanded = store().expanded[conn]
  if (!expanded) store().setExpanded(conn, [root.id])
}

export async function initTree(conn: string, engine: string, preferredDb?: string): Promise<void> {
  const current = store().trees[conn]
  if (current?.ready || current?.loading['__init__']) return
  store().updateTree(conn, (t) => ({ ...t, loading: { ...t.loading, __init__: true }, initError: null }))
  try {
    const names = (await service.listDatabases(conn)).map((d) => d.name)
    const saved = store().savedDatabase[conn]
    const database = [saved, preferredDb].find((d) => d && names.includes(d)) ?? names[0]
    store().updateTree(conn, (t) => ({ ...t, databases: names }))
    setRoot(conn, database)
    await selectInitialSchema(conn, engine)
    await restoreExpanded(conn, engine)
    store().updateTree(conn, (t) => ({ ...t, ready: true, loading: {} }))
  } catch (e) {
    store().updateTree(conn, (t) => ({ ...t, loading: {}, initError: toDbMessage(e) }))
  }
}

export async function changeDatabase(conn: string, database: string, engine: string): Promise<void> {
  store().setSavedDatabase(conn, database)
  const root = dbId(database)
  const expanded = store().expanded[conn] ?? []
  if (!expanded.includes(root)) store().setExpanded(conn, [...expanded, root])
  store().updateTree(conn, (t) => ({ ...emptyTree(), databases: t.databases, ready: true }))
  setRoot(conn, database)
  await selectInitialSchema(conn, engine)
  await restoreExpanded(conn, engine)
}

/** Nombres de los esquemas de la base actual (hijos del nodo de la base). */
export const schemasOf = (t: TreeState): string[] =>
  t.database ? (t.childIds[dbId(t.database)] ?? []).flatMap((id) => (t.nodes[id] ? [t.nodes[id].label] : [])) : []

/** Elige el esquema guardado, o el habitual del motor (public, dbo, main), o el primero. */
async function selectInitialSchema(conn: string, engine: string): Promise<void> {
  const db = store().trees[conn]?.database
  if (!db) return
  if (!store().trees[conn]?.nodes[dbId(db)]?.isLoaded) await loadChildren(conn, dbId(db), engine)
  const names = schemasOf(store().trees[conn])
  const saved = store().savedSchema[`${conn}|${db}`]
  const schema = [saved, 'public', 'dbo', 'main'].find((s) => s && names.includes(s)) ?? names[0]
  if (schema) await changeSchema(conn, schema, engine, false)
}

export async function changeSchema(conn: string, schema: string, engine: string, remember = true): Promise<void> {
  const db = store().trees[conn]?.database
  if (!db) return
  if (remember) store().setSavedSchema(`${conn}|${db}`, schema)
  store().updateTree(conn, (t) => ({ ...t, schema }))
  const id = schemaId(db, schema)
  if (!store().trees[conn]?.nodes[id]?.isLoaded) await loadChildren(conn, id, engine)
  // La primera vez que se abre un esquema, la carpeta Tablas aparece desplegada.
  const expanded = store().expanded[conn] ?? []
  if (!expanded.includes(id)) store().setExpanded(conn, [...expanded, id, folderId(db, schema, 'tables')])
}

export async function refreshNode(conn: string, nodeId: string, engine: string): Promise<void> {
  store().updateTree(conn, (t) => resetSubtree(t, nodeId))
  if ((store().expanded[conn] ?? []).includes(nodeId)) await restoreExpanded(conn, engine)
}

export async function refreshAll(conn: string, engine: string, preferredDb?: string): Promise<void> {
  store().resetTree(conn)
  await initTree(conn, engine, preferredDb)
}

export function collapseAllNodes(conn: string): void {
  // Base y esquema siguen "abiertos" (son los selectores); se pliega todo lo de dentro.
  store().setExpanded(conn, (store().expanded[conn] ?? []).filter((id) => id.startsWith('db:') || id.startsWith('schema:')))
}
