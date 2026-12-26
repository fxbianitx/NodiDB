// API pública del módulo explorer: lo único que otros módulos pueden importar.
export { default as ExplorerSidebar } from './components/ExplorerSidebar'
export { default as ExplorerSidebarActions } from './components/ExplorerSidebarActions'
export { useSchemaCatalog } from './hooks/useSchemaCatalog'
export { useDatabases } from './hooks/useDatabases'
export { explorerSelection, useExplorerDatabase } from './hooks/useExplorerDatabase'
export type { SchemaCatalog, SchemaCatalogData, CatalogTable } from './hooks/useSchemaCatalog'
export type {
  ColumnInfo,
  TableSummary,
  TableDetails,
  TableKind,
  IndexInfo,
  RelationInfo,
  FunctionSummary,
} from './types/explorer.types'
export type { DiagramTarget, TableTarget, TableView } from './types/tree.types'
