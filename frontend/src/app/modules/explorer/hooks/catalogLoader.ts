import { useExplorerStore } from '../state/explorerStore'
import { initTree, loadChildren } from './loadTree'

const tree = (conn: string) => useExplorerStore.getState().trees[conn]

/** Carga (sin expandir en la UI) la base y todos sus esquemas con sus tablas. */
export async function loadWholeCatalog(conn: string, engine: string, preferredDb?: string): Promise<void> {
  await initTree(conn, engine, preferredDb)
  const root = Object.values(tree(conn)?.nodes ?? {}).find((n) => n.type === 'database')
  if (root && !root.isLoaded) await loadChildren(conn, root.id, engine)
  const schemas = Object.values(tree(conn)?.nodes ?? {}).filter((n) => n.type === 'schema' && !n.isLoaded)
  await Promise.all(schemas.map((s) => loadChildren(conn, s.id, engine)))
}

/** Asegura que las columnas de una tabla/vista estén cargadas. */
export async function loadTableColumns(conn: string, engine: string, schema: string, table: string): Promise<void> {
  const node = Object.values(tree(conn)?.nodes ?? {}).find(
    (n) => (n.type === 'table' || n.type === 'view') && n.label === table && n.meta.schema === schema,
  )
  if (node && !node.isLoaded) await loadChildren(conn, node.id, engine)
}
