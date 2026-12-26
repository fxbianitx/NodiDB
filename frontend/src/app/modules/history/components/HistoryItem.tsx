import { Ban, CircleAlert } from 'lucide-react'
import { ConnectionDot } from '@/app/components/shared'
import { AnchoredPopover, ContextMenu, type MenuEntry } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { formatDuration, formatNumber } from '@/app/utils/format'
import type { QueryHistoryEntry } from '../types/history.types'
import { formatTime } from '../utils/groupByDay'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  entry: QueryHistoryEntry
  previewOpen: boolean
  menu: MenuEntry[]
  onPreview: (open: boolean) => void
  onOpen: () => void
}

export default function HistoryItem({ entry: e, previewOpen, menu, onPreview, onOpen }: Props) {
  const meta = [e.connectionName, formatDuration(e.durationMs), e.rowCount !== undefined ? txt.historyItem.rows(formatNumber(e.rowCount)) : null, formatTime(e.executedAt)].filter(Boolean)
  return (
    <ContextMenu items={menu}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPreview(!previewOpen)}
        onDoubleClick={() => {
          onPreview(false)
          onOpen()
        }}
        onKeyDown={(ev) => ev.key === 'Enter' && onOpen()}
        className={cn('relative mx-1 cursor-default rounded px-2 py-1.5 outline-none focus-visible:ring-1 focus-visible:ring-accent', previewOpen ? 'bg-active' : 'hover:bg-hover')}
      >
        <p className="line-clamp-2 break-all font-mono text-[length:var(--fs-ui-sm)] leading-4">{e.sql}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
          {e.status === 'error' && <CircleAlert size={11} className="shrink-0 text-error" aria-label={common.error} />}
          {e.status === 'cancelled' && <Ban size={11} className="shrink-0 text-faint" aria-label={txt.historyItem.canceled} />}
          <ConnectionDot color={e.connectionColor} />
          <span className="truncate">{meta.join(' · ')}</span>
        </p>
        <AnchoredPopover open={previewOpen} onOpenChange={onPreview}>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-[length:var(--fs-ui-sm)]">{e.sql}</pre>
          {e.errorMessage && <p className="border-t border-border px-3 py-2 font-mono text-[11px] text-error">{e.errorMessage}</p>}
        </AnchoredPopover>
      </div>
    </ContextMenu>
  )
}
