import { Table2 } from 'lucide-react'
import { EmptyState, TreeSkeleton } from '@/app/components/shared'
import { DbErrorState } from '@/app/modules/db-messages'
import type { ActiveConnection } from '@/app/context/connection/connection.types'
import { useExplorerActions } from '../hooks/useExplorerActions'
import { useExplorerSearch } from '../hooks/useExplorerSearch'
import { useExplorerTree } from '../hooks/useExplorerTree'
import { useTreeKeyboard } from '../hooks/useTreeKeyboard'
import { useExplorerStore } from '../state/explorerStore'
import type { DiagramTarget, TableTarget, TableView } from '../types/tree.types'
import DatabaseSelector from './DatabaseSelector'
import FilterInput from './FilterInput'
import SearchResults from './SearchResults'
import TreeView from './TreeView'
import { txt } from '../i18n'

export interface ExplorerHandlers {
  onOpenTable: (target: TableTarget, view: TableView) => void
  onNewQuery: (connectionId: string, sql: string) => void
  onOpenDiagram: (target: DiagramTarget) => void
}

export default function ExplorerContent({ connection, ...handlers }: ExplorerHandlers & { connection: ActiveConnection }) {
  const tree = useExplorerTree({ connectionId: connection.id, engine: connection.engine, preferredDatabase: connection.database })
  const search = useExplorerSearch(connection.id, connection.engine)
  const filterVisible = useExplorerStore((s) => s.filterVisible)
  const { open, diagram, menuFor } = useExplorerActions({ connectionId: connection.id, tree, ...handlers })
  const onKeyDown = useTreeKeyboard({ ...tree, open: (n) => open(n) })

  if (tree.initError)
    return <DbErrorState error={tree.initError} onRetry={tree.refreshAll} />
  if (tree.loading)
    return <TreeSkeleton />

  return (
    <div className="flex h-full flex-col">
      <DatabaseSelector
        databases={tree.databases}
        database={tree.database}
        schemas={tree.schemas}
        schema={tree.schema}
        onDatabaseChange={tree.selectDatabase}
        onSchemaChange={tree.selectSchema}
        onDiagram={() => tree.database && tree.schema && handlers.onOpenDiagram({ connectionId: connection.id, database: tree.database, schema: tree.schema })}
      />
      {filterVisible && <FilterInput value={search.query} onChange={search.setQuery} />}
      <div className="min-h-0 flex-1">
        {search.active ? (
          <SearchResults results={search.results} query={search.query} loading={search.loading} selectedId={tree.selectedId} menuFor={menuFor} onSelect={tree.select} onOpen={(n) => open(n)} onClear={() => search.setQuery('')} />
        ) : tree.empty ? (
          <EmptyState icon={Table2} title={txt.explorerContent.noTables} description={txt.explorerContent.isEmpty(tree.schema ?? tree.database ?? '')} />
        ) : (
          <TreeView rows={tree.rows} selectedId={tree.selectedId} menuFor={menuFor} onDiagram={diagram} onSelect={tree.select} onToggle={tree.toggle} onOpen={(n) => open(n)} onRetry={tree.retry} onKeyDown={onKeyDown} />
        )}
      </div>
    </div>
  )
}
