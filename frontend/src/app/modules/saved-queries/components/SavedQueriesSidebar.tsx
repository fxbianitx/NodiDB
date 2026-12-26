import { ChevronRight, Copy, Folder, FolderInput, Pencil, Trash2, SearchX, Bookmark, ExternalLink } from 'lucide-react'
import { EmptyState, ErrorState, ListSkeleton } from '@/app/components/shared'
import { Button, SearchInput, type MenuEntry } from '@/app/components/ui'
import { useConnections } from '@/app/modules/connections'
import { cn } from '@/app/utils/cn'
import { useSavedQueries } from '../hooks/useSavedQueries'
import type { SavedQuery } from '../types/saved-query.types'
import SavedQueryItem from './SavedQueryItem'
import { shortcutLabel } from '@/app/utils/platform'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  /** Abre la consulta en una pestaña (lo resuelve el workspace). */
  onOpen: (query: SavedQuery) => void
  onNewQuery?: () => void
}

export default function SavedQueriesSidebar({ onOpen, onNewQuery }: Props) {
  const s = useSavedQueries()
  const { connections } = useConnections()

  const menuFor = (q: SavedQuery): MenuEntry[] => [
    { id: 'open', label: common.open, icon: <ExternalLink size={13} />, onSelect: () => onOpen(q) },
    { id: 'rename', label: common.rename, icon: <Pencil size={13} />, shortcut: 'f2', opensField: true, onSelect: () => s.startRename(q.id) },
    { id: 'dup', label: common.duplicate, icon: <Copy size={13} />, onSelect: () => void s.duplicate(q) },
    { id: 'move', label: common.moveToFolderMenu, icon: <FolderInput size={13} />, onSelect: () => s.requestMove(q) },
    { id: 'copy', label: common.copySql, icon: <Copy size={13} />, onSelect: () => void s.copySql(q) },
    { id: 's', label: '', separator: true },
    { id: 'delete', label: common.delete, icon: <Trash2 size={13} />, danger: true, onSelect: () => s.requestDelete(q) },
  ]

  if (s.loadError) return <ErrorState message={s.loadError} onRetry={s.retryLoad} />
  if (s.loading) return <ListSkeleton rowClassName="h-9" />

  return (
    <div className="flex h-full flex-col">
      <div className="px-2 pb-2">
        <SearchInput placeholder={txt.savedQueriesSidebar.searchQueries} aria-label={txt.savedQueriesSidebar.searchSavedQueries} value={s.search} onValueChange={s.setSearch} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-2">
        {s.queries.length === 0 && <EmptyState icon={Bookmark} title={txt.savedQueriesSidebar.noSavedQueries} description={txt.savedQueriesSidebar.saveAQueryWithFrom(shortcutLabel(SHORTCUTS.saveQuery))} action={onNewQuery && <Button size="sm" variant="primary" onClick={onNewQuery}>{common.newQuery}</Button>} />}
        {s.queries.length > 0 && s.groups.length === 0 && <EmptyState icon={SearchX} title={common.noResults} description={common.nothingMatches(s.search)} action={<Button size="sm" onClick={() => s.setSearch('')}>{common.clearSearch}</Button>} />}
        {s.groups.map((g) => {
          const collapsed = s.collapsed.includes(g.folder)
          return (
            <div key={g.folder} role="group" aria-label={g.folder}>
              <button type="button" aria-expanded={!collapsed} onClick={() => s.toggleFolder(g.folder)} className="flex h-7 w-full cursor-pointer items-center gap-1.5 px-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent">
                <ChevronRight size={12} className={cn('shrink-0 text-muted transition-transform', !collapsed && 'rotate-90')} />
                <Folder size={13} className="shrink-0 text-muted" />
                <span className="section-label flex-1 truncate">{g.folder}</span>
                <span className="font-mono text-[11px] text-faint">{g.queries.length}</span>
              </button>
              {!collapsed && g.queries.map((q) => (
                <SavedQueryItem
                  key={q.id}
                  query={q}
                  connection={connections.find((c) => c.id === q.connectionId)}
                  renaming={s.renamingId === q.id}
                  menu={menuFor(q)}
                  onOpen={() => onOpen(q)}
                  onStartRename={() => s.startRename(q.id)}
                  onRename={(name) => s.rename(q, name)}
                  onCancelRename={() => s.startRename(null)}
                />
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
