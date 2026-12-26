export interface DatabaseInfo {
  name: string
}

export interface SchemaInfo {
  name: string
}

export type TableKind = 'table' | 'view' | 'materialized_view'

export interface TableSummary {
  schema: string
  name: string
  kind: TableKind
  estimatedRows: number
  sizeBytes: number
  comment?: string
}

export interface ForeignKeyRef {
  schema: string
  table: string
  column: string
}

export interface ColumnInfo {
  name: string
  dataType: string
  nullable: boolean
  defaultValue?: string
  isPrimaryKey: boolean
  foreignKey?: ForeignKeyRef
  comment?: string
}

export interface IndexInfo {
  name: string
  columns: string[]
  isUnique: boolean
  isPrimary: boolean
  method: string
}

export interface RelationInfo {
  fromTable: string
  fromColumn: string
  toTable: string
  toColumn: string
  constraintName: string
}

export interface FunctionSummary {
  schema: string
  name: string
  returnType: string
  arguments: string
}

export interface TableDetails {
  summary: TableSummary
  columns: ColumnInfo[]
  indexes: IndexInfo[]
  relationsOut: RelationInfo[]
  relationsIn: RelationInfo[]
}

export type NodeType = 'database' | 'schema' | 'folder' | 'table' | 'view' | 'function' | 'column'
export type FolderKind = 'tables' | 'views' | 'functions'

export interface NodeMeta {
  database?: string
  schema?: string
  folderKind?: FolderKind
  /** Carpetas: cuántos elementos tiene. */
  childCount?: number
  kind?: TableKind
  estimatedRows?: number
  sizeBytes?: number
  comment?: string
  dataType?: string
  isPrimaryKey?: boolean
  nullable?: boolean
  foreignKey?: ForeignKeyRef
  returnType?: string
  arguments?: string
}

export interface ExplorerNode {
  id: string
  type: NodeType
  label: string
  parentId: string | null
  hasChildren: boolean
  isLoaded: boolean
  meta: NodeMeta
}
