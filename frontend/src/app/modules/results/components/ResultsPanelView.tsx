import { EmptyState } from '@/app/components/shared'
import { Table2 } from 'lucide-react'
import type { QueryRun } from '@/app/modules/query-editor'
import { formatDuration, formatNumber } from '@/app/utils/format'
import type { FileExportFormat } from '../types/results.types'
import { guessTableName } from '../utils/serialize'
import ResultTabs from './ResultTabs'
import ResultsFooter from './ResultsFooter'
import ResultsGrid from './ResultsGrid'
import ResultNotices from './ResultNotices'
import { CancelledView, ErrorView, IdleView, RunningView } from './StateViews'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  run?: QueryRun
  elapsedMs: number
  loadingMore: boolean
  activeIndex: number
  onActiveChange: (i: number) => void
  onCancel: () => void
  onGoToError: () => void
  onLoadMore: (resultIndex: number) => void
  onExport: (format: FileExportFormat, resultIndex: number) => void
}

export default function ResultsPanelView({ run, elapsedMs, loadingMore, activeIndex, onActiveChange, onCancel, onGoToError, onLoadMore, onExport }: Props) {
  if (!run || run.status === 'idle') return <IdleView />
  if (run.status === 'running') return <RunningView elapsedMs={elapsedMs} onCancel={onCancel} />
  if (run.status === 'cancelled') return <CancelledView />
  if (run.status === 'error')
    return <ErrorView error={run.error ?? { message: common.error }} onGoToError={onGoToError} />
  if (run.results.length === 0) return <EmptyState icon={Table2} title={txt.resultsPanelView.theQueryReturnedNoResults} />

  const index = Math.min(activeIndex, run.results.length - 1)
  const r = run.results[index]
  const hasRows = r.columns.length > 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      {run.results.length > 1 && <ResultTabs statements={run.results.map((x) => x.statement)} active={index} onChange={onActiveChange} />}
      {r.messages && r.messages.length > 0 && <ResultNotices messages={r.messages} />}
      <div className="min-h-0 flex-1">
        {hasRows ? (
          <ResultsGrid key={`${run.runId}:${index}`} columns={r.columns} rows={r.rows} tableName={guessTableName(r.statement)} />
        ) : (
          <EmptyState title={txt.resultsPanelView.rowsAffected(formatNumber(r.rowsAffected ?? 0), formatDuration(r.durationMs))} />
        )}
      </div>
      <ResultsFooter
        rows={hasRows ? r.rows.length : (r.rowsAffected ?? 0)}
        durationMs={r.durationMs}
        index={index}
        count={run.results.length}
        truncated={r.truncated}
        loadingMore={loadingMore}
        canExport={hasRows}
        onLoadMore={() => onLoadMore(index)}
        onExport={(f) => onExport(f, index)}
      />
    </div>
  )
}
