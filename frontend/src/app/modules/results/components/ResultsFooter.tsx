import { Loader2 } from 'lucide-react'
import { Badge, Button } from '@/app/components/ui'
import { formatDuration, formatNumber } from '@/app/utils/format'
import type { FileExportFormat } from '../types/results.types'
import ExportMenu from './ExportMenu'
import { txt } from '../i18n'

interface Props {
  rows: number
  durationMs: number
  index: number
  count: number
  truncated: boolean
  loadingMore: boolean
  canExport: boolean
  onLoadMore: () => void
  onExport: (format: FileExportFormat) => void
}

export default function ResultsFooter(p: Props) {
  return (
    <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-sidebar px-2 text-[length:var(--fs-ui-sm)] text-muted">
      <div className="flex items-center gap-3">
        <span className="font-mono">
          {txt.resultsFooter.rows(formatNumber(p.rows), formatDuration(p.durationMs))}
          {p.count > 1 && txt.resultsFooter.resultOf(p.index + 1, p.count)}
        </span>
        {p.truncated && (
          <>
            <Badge tone="warning" size="sm">{txt.resultsFooter.limitedTo(formatNumber(p.rows))}</Badge>
            <Button size="sm" variant="ghost" onClick={p.onLoadMore} disabled={p.loadingMore}>
              {p.loadingMore && <Loader2 size={11} className="animate-spin" />}
              {txt.resultsFooter.loadMore}
            </Button>
          </>
        )}
      </div>
      <ExportMenu disabled={!p.canExport} onExport={p.onExport} />
    </footer>
  )
}
