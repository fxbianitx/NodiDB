import { matchesText } from '@/app/utils/searchText'
import { Copy, ExternalLink, Network, Pencil, SearchX, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConnectionDot, EmptyState, ErrorState, ListSkeleton } from '@/app/components/shared'
import { Button, ContextMenu, Dialog, Input, SearchInput, type MenuEntry } from '@/app/components/ui'
import { useConnections } from '@/app/modules/connections'
import { formatRelativeTime } from '@/app/utils/format'
import { useSavedDiagramsStore } from '../state/savedDiagramsStore'
import type { SavedDiagram } from '../types/er.types'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  onOpen: (d: SavedDiagram) => void
  /** Renombrado (null) o borrado: el workspace actualiza o cierra sus pestañas. */
  onChanged: (id: string, name: string | null) => void
}

/** Diagramas guardados (apartado "Diagramas" del panel Guardados). */
export default function SavedDiagramsList({ onOpen, onChanged }: Props) {
  const s = useSavedDiagramsStore()
  const { connections } = useConnections()
  const [search, setSearch] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<SavedDiagram | null>(null)

  useEffect(() => void (!s.loaded && s.load()), [s])
  // Solo los diagramas de la conexión de esta ventana.
  const activeId = useActiveConnectionStore((st) => st.active?.id)
  const mine = useMemo(() => s.diagrams.filter((d) => d.connectionId === activeId), [s.diagrams, activeId])
  const list = useMemo(() => {
    return mine.filter((d) => matchesText(`${d.name} ${d.schema}`, search))
  }, [mine, search])

  const rename = async (d: SavedDiagram, name: string) => {
    setRenaming(null)
    if (!name.trim() || name.trim() === d.name) return
    await s.update(d.id, { name: name.trim() })
    onChanged(d.id, name.trim())
  }
  const duplicate = async (d: SavedDiagram) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...draft } = d
    void [_id, _c, _u]
    onOpen(await s.create({ ...draft, name: common.copyOf(d.name) }))
  }
  const remove = async (d: SavedDiagram) => {
    setDeleting(null)
    await s.remove(d.id)
    onChanged(d.id, null)
    toast.success(txt.savedDiagramsList.diagramDeleted)
  }

  const menuFor = (d: SavedDiagram): MenuEntry[] => [
    { id: 'open', label: common.open, icon: <ExternalLink size={13} />, onSelect: () => onOpen(d) },
    { id: 'rename', label: common.rename, icon: <Pencil size={13} />, opensField: true, onSelect: () => setRenaming(d.id) },
    { id: 'dup', label: common.duplicate, icon: <Copy size={13} />, onSelect: () => void duplicate(d) },
    { id: 's', label: '', separator: true },
    { id: 'delete', label: common.delete, icon: <Trash2 size={13} />, danger: true, onSelect: () => setDeleting(d) },
  ]

  if (s.error) return <ErrorState message={s.error} onRetry={() => void s.load()} />
  if (!s.loaded) return <ListSkeleton rowClassName="h-9" />

  return (
    <div className="flex h-full flex-col">
      <div className="px-2 pb-2">
        <SearchInput placeholder={txt.savedDiagramsList.searchDiagrams} aria-label={txt.savedDiagramsList.searchSavedDiagrams} value={search} onValueChange={setSearch} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-2">
        {mine.length === 0 && <EmptyState icon={Network} title={txt.savedDiagramsList.noSavedDiagrams} description={txt.savedDiagramsList.openASchemasErDiagram} />}
        {mine.length > 0 && list.length === 0 && <EmptyState icon={SearchX} title={common.noResults} description={common.nothingMatches(search)} action={<Button size="sm" onClick={() => setSearch('')}>{common.clearSearch}</Button>} />}
        {list.map((d) => {
          const conn = connections.find((c) => c.id === d.connectionId)
          return (
            <ContextMenu key={d.id} items={menuFor(d)}>
              <div role="button" tabIndex={0} onClick={() => renaming !== d.id && onOpen(d)} onKeyDown={(e) => e.key === 'Enter' && renaming !== d.id && onOpen(d)} className="flex cursor-pointer items-start gap-2 px-3 py-1.5 outline-none hover:bg-hover focus-visible:bg-hover">
                <Network size={13} className="mt-0.5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  {renaming === d.id ? (
                    <Input autoFocus size="sm" aria-label={common.newName} defaultValue={d.name} onFocus={(e) => e.currentTarget.select()} onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => void rename(d, e.currentTarget.value)}
                      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') void rename(d, e.currentTarget.value); if (e.key === 'Escape') setRenaming(null) }} />
                  ) : (
                    <p className="truncate text-[length:var(--fs-ui)] text-text">{d.name}</p>
                  )}
                  <p className="flex items-center gap-1.5 truncate text-[11px] text-muted">
                    {conn && <ConnectionDot color={conn.color} />}
                    <span className="truncate font-mono" title={`${conn?.name ?? ''} · ${d.database}.${d.schema}`}>{d.schema}</span>
                    <span className="shrink-0 text-faint">· {txt.savedDiagramsList.tables(d.tables.length)} · {formatRelativeTime(d.updatedAt)}</span>
                  </p>
                </div>
              </div>
            </ContextMenu>
          )
        })}
      </div>
      {deleting && (
        <Dialog open onOpenChange={(o) => !o && setDeleting(null)} title={txt.savedDiagramsList.deleteDiagram}
          footer={<><Button size="sm" onClick={() => setDeleting(null)}>{common.cancel}</Button><Button size="sm" variant="danger" onClick={() => void remove(deleting)}>{common.delete}</Button></>}>
          <p className="text-[length:var(--fs-ui)]">{txt.savedDiagramsList.deleteExplanation(deleting.name)}</p>
        </Dialog>
      )}
    </div>
  )
}
