import { Plus, SearchX, Table2 } from 'lucide-react'
import { useCallback, useMemo, useState, type KeyboardEvent } from 'react'
import { EmptyState, GridSkeleton, LoadingOverlay } from '@/app/components/shared'
import { Button } from '@/app/components/ui'
import type { Connection } from '@/app/modules/connections'
import { EditBar, SaveConfirmDialog, type RowEditor } from '@/app/modules/editing'
import type { TableDetails, TableSummary } from '@/app/modules/explorer'
import { ResultsGrid, type GridColumn } from '@/app/modules/results'
import type { TableDataApi } from '../../hooks/useTableData'
import { ErrorBlock } from '../AsyncState'
import FilterBar from './FilterBar'
import Pagination from './Pagination'
import SqlPreview from './SqlPreview'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Alto que se deja bajo la última fila para que la barra de cambios no la tape. */
const BAR_SPACE = { changes: 64, error: 136 }

interface Props {
  d: TableDataApi
  /** Edición de filas (cambios sin guardar, Guardar/Descartar). */
  editor: RowEditor
  connection?: Connection
  table: string
  summary: TableSummary | null
  /** Estructura de la tabla: marca PK y FK en la rejilla. */
  details: TableDetails | null
  onOpenReference: (ref: NonNullable<GridColumn['foreignKey']>, value: unknown) => void
  onCopySql: () => void
}

export default function DataView({ d, editor, connection, table, summary, details, onOpenReference, onCopySql }: Props) {
  const [sqlOpen, setSqlOpen] = useState(false)
  const [columnsSlot, setColumnsSlot] = useState<HTMLElement | null>(null)
  const fetching = d.status === 'loading'
  const columns = useMemo<GridColumn[]>(() => {
    const meta = new Map((details?.columns ?? []).map((c) => [c.name, c]))
    return (d.result?.columns ?? []).map((c) => ({ ...c, isPrimaryKey: meta.get(c.name)?.isPrimaryKey, foreignKey: meta.get(c.name)?.foreignKey }))
  }, [d.result, details])
  const addButton = (
    <Button size="sm" onClick={editor.addRow} disabled={editor.phase.kind === 'saving'}>
      <Plus size={12} />
      {txt.dataView.addRow}
    </Button>
  )
  const openReference = useCallback((col: GridColumn, value: unknown) => col.foreignKey && onOpenReference(col.foreignKey, value), [onOpenReference])
  const body = () => {
    if (!d.result) {
      if (d.status === 'error') return <ErrorBlock error={d.error} onRetry={d.reload} />
      return <GridSkeleton columns={details?.columns.length || 6} />
    }
    if (d.status === 'error') return <ErrorBlock error={d.error} onRetry={d.reload} />
    // Con filas nuevas sin guardar se muestra la rejilla aunque la página esté vacía.
    if (d.result.rows.length === 0 && editor.edits.inserts.length === 0)
      return d.filters.activeCount > 0
        ? <EmptyState icon={SearchX} title={common.noResults} description={txt.dataView.noRowsMatchTheApplied} action={<Button size="sm" onClick={d.filters.clear}>{txt.dataView.clearFilters}</Button>} />
        : <EmptyState icon={Table2} title={txt.dataView.theTableIsEmpty} action={editor.canInsert ? addButton : undefined} />
    return (
      <ResultsGrid
        columns={columns}
        rows={editor.displayRows}
        tableName={table}
        serverSort={{ value: d.orderBy, onChange: d.setOrderBy }}
        onCellFilter={d.filters.addFromCell}
        columnsSlot={columnsSlot}
        onOpenReference={openReference}
        editing={editor.grid}
        rowOffset={Math.max(0, d.from - 1)}
        bottomSpace={editor.changes > 0 ? (editor.phase.kind === 'error' ? BAR_SPACE.error : BAR_SPACE.changes) : 0}
      />
    )
  }

  // ⌘S / Ctrl+S guarda las filas editadas (desde la rejilla, los filtros o la barra).
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's' && editor.changes > 0) {
      e.preventDefault()
      editor.save()
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={onKeyDown}>
      <FilterBar
        filters={d.filters}
        columns={d.columns}
        sqlOpen={sqlOpen}
        onToggleSql={() => setSqlOpen((o) => !o)}
        columnsSlotRef={setColumnsSlot}
        onApply={d.filters.apply}
        onClear={d.filters.clear}
        actions={editor.canInsert && d.result ? addButton : undefined}
      />
      {sqlOpen && <SqlPreview sql={d.sql} onCopy={onCopySql} />}
      <div className="relative min-h-0 flex-1">
        <div className="h-full">{body()}</div>
        {fetching && d.result && <LoadingOverlay label={txt.dataView.loadingRows} />}
        <EditBar editor={editor} onReload={d.reload} />
      </div>
      <SaveConfirmDialog editor={editor} connection={connection} />
      <Pagination summary={summary} failed={d.status === 'error' || !d.result} from={d.from} to={d.to} total={d.total} counting={d.counting} onCountAll={d.countAll} onStopCounting={d.stopCounting} pageSize={d.pageSize} hasPrev={d.hasPrev} hasNext={d.hasNext} onPrev={d.prev} onNext={d.next} onPageSize={d.setPageSize} />
    </div>
  )
}
