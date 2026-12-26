import { History as HistoryIcon, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Copy, FilePlus2, Save, TextCursorInput, Trash2 } from 'lucide-react'
import { EmptyState, ErrorState, ListSkeleton } from '@/app/components/shared'
import { Button, type MenuEntry } from '@/app/components/ui'
import { useHistory } from '../hooks/useHistory'
import type { QueryHistoryEntry } from '../types/history.types'
import ClearHistoryDialog from './ClearHistoryDialog'
import HistoryItem from './HistoryItem'
import HistoryToolbar from './HistoryToolbar'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  onOpenInTab: (entry: QueryHistoryEntry) => void
  onInsertInCurrent: (entry: QueryHistoryEntry) => void
  onSaveAsQuery: (entry: QueryHistoryEntry) => void
  onNewQuery?: () => void
}

export default function HistorySidebar({ onOpenInTab, onInsertInCurrent, onSaveAsQuery, onNewQuery }: Props) {
  const h = useHistory()
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const menuFor = (e: QueryHistoryEntry): MenuEntry[] => [
    { id: 'tab', label: txt.historySidebar.openInNewTab, icon: <FilePlus2 size={13} />, onSelect: () => onOpenInTab(e) },
    { id: 'insert', label: txt.historySidebar.insertIntoTheCurrentTab, icon: <TextCursorInput size={13} />, onSelect: () => onInsertInCurrent(e) },
    { id: 'copy', label: common.copySql, icon: <Copy size={13} />, onSelect: () => void h.copySql(e.sql) },
    { id: 'save', label: txt.historySidebar.saveAsQuery, icon: <Save size={13} />, onSelect: () => onSaveAsQuery(e) },
    { id: 's', label: '', separator: true },
    { id: 'delete', label: txt.historySidebar.removeFromHistory, icon: <Trash2 size={13} />, danger: true, onSelect: () => void h.removeEntry(e.id) },
  ]

  if (h.loadError) return <ErrorState message={h.loadError} onRetry={h.retryLoad} />
  if (h.loading) return <ListSkeleton rowClassName="h-10" />

  return (
    <div className="flex h-full flex-col">
      <HistoryToolbar
        search={h.search} onSearch={h.setSearch} connections={h.connections} connectionId={h.connectionId} onConnection={h.setConnectionId}
        status={h.status} onStatus={h.setStatus} canClear={h.total > 0} onClear={() => setConfirmClear(true)}
      />
      <div className="min-h-0 flex-1 overflow-auto pb-2">
        {h.total === 0 && <EmptyState icon={HistoryIcon} title={txt.historySidebar.noHistory} description={txt.historySidebar.theQueriesYouRunWill} action={onNewQuery && <Button size="sm" variant="primary" onClick={onNewQuery}>{common.newQuery}</Button>} />}
        {h.total > 0 && h.groups.length === 0 && <EmptyState icon={SearchX} title={common.noResults} description={txt.historySidebar.noEntriesMatchTheFilters} action={<Button size="sm" onClick={h.resetFilters}>{txt.historySidebar.clearFilters}</Button>} />}
        {h.groups.map((g) => (
          <section key={g.key}>
            <h3 className="section-label sticky top-0 z-10 bg-sidebar px-3 py-1.5">{g.label}</h3>
            {g.entries.map((e) => (
              <HistoryItem key={e.id} entry={e} menu={menuFor(e)} previewOpen={previewId === e.id} onPreview={(open) => setPreviewId(open ? e.id : null)} onOpen={() => onOpenInTab(e)} />
            ))}
          </section>
        ))}
      </div>
      <ClearHistoryDialog open={confirmClear} onCancel={() => setConfirmClear(false)} onConfirm={() => { setConfirmClear(false); void h.clearAll() }} />
    </div>
  )
}
