import type {
  ColumnInfo,
  ExplorerNode,
  FolderKind,
  FunctionSummary,
  SchemaInfo,
  TableSummary,
} from '../types/explorer.types'
import { columnId, dbId, folderId, itemId, schemaId } from './nodeIds'

/** Resultado de cargar los hijos de un nodo: hijos directos y, opcionalmente, nietos ya conocidos. */
export interface LoadedChildren {
  direct: ExplorerNode[]
  nested: Record<string, ExplorerNode[]>
}

export const buildDatabaseNode = (db: string): ExplorerNode => ({
  id: dbId(db), type: 'database', label: db, parentId: null, hasChildren: true, isLoaded: false, meta: { database: db },
})

export const buildSchemaNodes = (db: string, schemas: SchemaInfo[]): LoadedChildren => ({
  direct: schemas.map((s) => ({
    id: schemaId(db, s.name), type: 'schema', label: s.name, parentId: dbId(db),
    hasChildren: true, isLoaded: false, meta: { database: db, schema: s.name },
  })),
  nested: {},
})

export function buildSchemaContents(
  db: string,
  schema: string,
  tables: TableSummary[],
  functions: FunctionSummary[],
): LoadedChildren {
  const parentId = schemaId(db, schema)
  const folder = (kind: FolderKind, count: number): ExplorerNode => ({
    id: folderId(db, schema, kind), type: 'folder', label: kind, parentId,
    hasChildren: count > 0, isLoaded: true, meta: { database: db, schema, folderKind: kind, childCount: count },
  })
  const tableNode = (t: TableSummary): ExplorerNode => {
    const type = t.kind === 'table' ? 'table' : 'view'
    return {
      id: itemId(type, db, schema, t.name), type, label: t.name,
      parentId: folderId(db, schema, type === 'table' ? 'tables' : 'views'),
      hasChildren: true, isLoaded: false,
      meta: { database: db, schema, kind: t.kind, estimatedRows: t.estimatedRows, sizeBytes: t.sizeBytes, comment: t.comment },
    }
  }
  const fnNode = (f: FunctionSummary): ExplorerNode => ({
    id: itemId('function', db, schema, f.name), type: 'function', label: f.name,
    parentId: folderId(db, schema, 'functions'), hasChildren: false, isLoaded: true,
    meta: { database: db, schema, returnType: f.returnType, arguments: f.arguments },
  })

  const nodes = tables.map(tableNode)
  const tableNodes = nodes.filter((n) => n.type === 'table')
  const viewNodes = nodes.filter((n) => n.type === 'view')
  const fnNodes = functions.map(fnNode)
  const folders = [
    { kind: 'tables' as const, items: tableNodes },
    { kind: 'views' as const, items: viewNodes },
    { kind: 'functions' as const, items: fnNodes },
  ].filter((f) => f.items.length > 0)

  return {
    direct: folders.map((f) => folder(f.kind, f.items.length)),
    nested: Object.fromEntries(folders.map((f) => [folderId(db, schema, f.kind), f.items])),
  }
}

export const buildColumnNodes = (parent: ExplorerNode, columns: ColumnInfo[]): LoadedChildren => ({
  direct: columns.map((c) => ({
    id: columnId(parent.id, c.name), type: 'column', label: c.name, parentId: parent.id,
    hasChildren: false, isLoaded: true,
    meta: {
      database: parent.meta.database, schema: parent.meta.schema, dataType: c.dataType,
      isPrimaryKey: c.isPrimaryKey, nullable: c.nullable, foreignKey: c.foreignKey, comment: c.comment,
    },
  })),
  nested: {},
})
