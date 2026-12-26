import { FolderPlus, Plus, SearchX } from 'lucide-react'
import { EmptyState, ErrorState, ListSkeleton } from '@/app/components/shared'
import { Button, IconButton, SearchInput } from '@/app/components/ui'
import { useConnections } from '../../hooks/useConnections'
import { useConnectionHomeStore } from '../../state/connectionHomeStore'
import type { Connection } from '../../types/connection.types'
import { buildConnectionMenu } from '../../utils/buildConnectionMenu'
import ConnectionGroup from '../ConnectionGroup'
import ConnectionRow from '../ConnectionRow'
import NewFolderInput from '../NewFolderInput'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Lista de conexiones guardadas: clic para ver o editar, doble clic para conectar. */
export default function HomeSidebar() {
  const c = useConnections()
  const view = useConnectionHomeStore((s) => s.view)
  const selected = view.kind === 'edit' ? view.id : null

  const menuFor = (conn: Connection) =>
    buildConnectionMenu(conn, c.statusOf(conn.id), {
      onConnect: (x) => void c.connect(x),
      onDisconnect: (x) => void c.disconnect(x),
      onOpenInNewWindow: (x) => void c.openInNewWindow(x),
      onEdit: c.edit,
      onDuplicate: (x) => void c.duplicate(x),
      onCopyHost: (x) => void c.copyHost(x),
      onMove: c.requestMove,
      onDelete: c.requestDelete,
    })

  return (
    <aside aria-label={txt.homeSidebar.savedConnections} className="flex w-72 shrink-0 flex-col border-r border-border bg-sidebar">
      <div className="flex items-center gap-1 px-3 pb-2 pt-3">
        <h2 className="section-label flex-1 text-text">{common.connections}</h2>
        <IconButton size="sm" label={common.newFolder} onClick={() => c.setCreatingFolder(true)}><FolderPlus size={14} /></IconButton>
      </div>
      <div className="px-3 pb-2">
        <SearchInput placeholder={txt.homeSidebar.searchConnections} aria-label={txt.homeSidebar.searchConnections2} value={c.search} onValueChange={c.setSearch} />
      </div>
      <div role="tree" aria-label={common.connections} className="min-h-0 flex-1 overflow-auto pb-2">
        {c.loadError ? (
          <ErrorState message={c.loadError} onRetry={c.retryLoad} />
        ) : c.loading ? (
          <ListSkeleton />
        ) : (
          <>
            {c.creatingFolder && (
              <NewFolderInput
                onSubmit={(name) => {
                  c.addFolder(name)
                  c.setCreatingFolder(false)
                }}
                onCancel={() => c.setCreatingFolder(false)}
              />
            )}
            {c.groups.map((g) => (
              <ConnectionGroup key={g.folder} folder={g.folder} items={g.connections} collapsed={c.collapsed.includes(g.folder)} onToggle={() => c.toggleFolder(g.folder)} onRemove={g.connections.length === 0 ? () => c.removeFolder(g.folder) : undefined}>
                {g.connections.map((conn) => (
                  <ConnectionRow
                    key={conn.id}
                    connection={conn}
                    status={c.statusOf(conn.id)}
                    error={c.errorOf(conn.id)}
                    active={conn.id === selected}
                    menu={menuFor(conn)}
                    onSelect={() => c.edit(conn)}
                    onOpen={() => void c.connect(conn)}
                  />
                ))}
              </ConnectionGroup>
            ))}
            {c.groups.length === 0 && c.search && (
              <EmptyState icon={SearchX} title={common.noResults} description={common.nothingMatches(c.search)} action={<Button size="sm" onClick={() => c.setSearch('')}>{common.clearSearch}</Button>} />
            )}
          </>
        )}
      </div>
      <div className="border-t border-border p-3">
        <Button variant="primary" className="w-full" onClick={() => c.create()}><Plus size={14} />{txt.homeSidebar.newConnection}</Button>
      </div>
    </aside>
  )
}
