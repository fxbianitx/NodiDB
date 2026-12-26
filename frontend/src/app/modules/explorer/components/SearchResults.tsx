import { Loader2, SearchX } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import { Button, ContextMenu, type MenuEntry } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { formatCompact } from '@/app/utils/format'
import { useRowHeight } from '@/app/modules/settings'
import { ROW_HEIGHT } from '../constants/explorer.constants'
import type { ExplorerNode } from '../types/explorer.types'
import HighlightText from './HighlightText'
import NodeIcon from './NodeIcon'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  results: ExplorerNode[]
  query: string
  loading: boolean
  selectedId: string | null
  menuFor: (node: ExplorerNode) => MenuEntry[]
  onSelect: (id: string) => void
  onOpen: (node: ExplorerNode) => void
  onClear: () => void
}

export default function SearchResults({ results, query, loading, selectedId, menuFor, onSelect, onOpen, onClear }: Props) {
  const rowHeight = useRowHeight(ROW_HEIGHT)
  if (results.length === 0) {
    return loading ? (
      <div className="flex items-center gap-2 px-3 py-2 text-[length:var(--fs-ui-sm)] text-muted"><Loader2 size={12} className="animate-spin" />{txt.searchResults.searching}</div>
    ) : (
      <EmptyState icon={SearchX} title={common.noMatches} description={txt.searchResults.noTableOrViewMatches(query)} action={<Button size="sm" onClick={onClear}>{common.clearFilter}</Button>} />
    )
  }
  return (
    <div role="listbox" aria-label={common.results} className="h-full overflow-auto">
      {results.map((n) => (
        <ContextMenu key={n.id} items={menuFor(n)}>
          <div
            role="option"
            aria-selected={n.id === selectedId}
            tabIndex={0}
            onFocus={() => onSelect(n.id)}
            onKeyDown={(e) => e.key === 'Enter' && onOpen(n)}
            style={{ height: rowHeight }}
            onClick={() => onSelect(n.id)}
            onDoubleClick={() => onOpen(n)}
            className={cn('flex cursor-default select-none items-center gap-1.5 px-3 text-[length:var(--fs-ui)] outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent', n.id === selectedId ? 'bg-active' : 'hover:bg-hover')}
          >
            <NodeIcon type={n.type} />
            <span className="truncate"><HighlightText text={n.label} query={query} /></span>
            <span className="min-w-2 flex-1" />
            <span className="shrink-0 font-mono text-[11px] text-faint">{n.meta.schema}</span>
            <span className="w-9 shrink-0 text-right font-mono text-[11px] text-faint">{formatCompact(n.meta.estimatedRows ?? 0)}</span>
          </div>
        </ContextMenu>
      ))}
      {loading && <div className="flex items-center gap-2 px-3 py-1 text-[length:var(--fs-ui-sm)] text-muted"><Loader2 size={12} className="animate-spin" />{txt.searchResults.loadingSchemas}</div>}
    </div>
  )
}
