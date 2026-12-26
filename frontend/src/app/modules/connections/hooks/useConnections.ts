import { toastDbError } from '@/app/modules/db-messages'
import { toast } from 'sonner'
import { useEffect, useMemo } from 'react'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import type { Connection } from '../types/connection.types'
import { listConnections } from '../services/connectionsService'
import { useConnectionDialogsStore } from '../state/connectionDialogsStore'
import { showHome } from '../state/connectionHomeStore'
import { useConnectionsStore } from '../state/connectionsStore'
import { groupByFolder, listFolders } from '../utils/grouping'
import { connectionActions, useConnectionActions } from './useConnectionActions'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { setWindowTitle } from '@/app/context/window'
import { toActiveConnection } from '../utils/connectionMapper'
import { txt } from '../i18n'

/** Carga la lista una sola vez por ventana. */
export async function loadConnectionsOnce(): Promise<void> {
  const s = useConnectionsStore.getState()
  if (s.loaded || s.loading) return
  s.setLoading(true)
  try {
    useConnectionsStore.getState().setConnections(await listConnections())
  } catch (e) {
    const message = e instanceof Error ? e.message : txt.useConnections.couldntLoadTheConnections
    useConnectionsStore.getState().setLoadError(message)
    toastDbError(e, txt.useConnections.couldntLoadTheConnections)
  }
}

/**
 * Vuelve a pedir la lista (otra ventana la cambió). Si la conexión de esta ventana se borró,
 * se vuelve a la pantalla de conexiones; si se editó, se actualiza su nombre y color.
 */
export async function reloadConnections(): Promise<void> {
  try {
    const list = await listConnections()
    useConnectionsStore.getState().setConnections(list)
    const active = useActiveConnectionStore.getState().active
    if (!active) return
    const mine = list.find((c) => c.id === active.id)
    if (!mine) {
      toast(txt.useConnections.wasDeletedInAnotherWindow(active.name))
      await connectionActions.disconnect()
      return
    }
    useActiveConnectionStore.getState().setActive(toActiveConnection(mine))
    void setWindowTitle(`${mine.name} — NodiDB`)
  } catch {
    /* se reintentará con el siguiente aviso */
  }
}

/** Lista, búsqueda, agrupación por carpeta, estado por conexión y acciones. */
export function useConnections() {
  const s = useConnectionsStore()
  const dialogs = useConnectionDialogsStore.getState
  const { active } = useActiveConnection()
  const actions = useConnectionActions()

  useEffect(() => {
    void loadConnectionsOnce()
  }, [])

  const groups = useMemo(
    () => groupByFolder(s.connections, s.extraFolders, s.search),
    [s.connections, s.extraFolders, s.search],
  )
  const folders = useMemo(() => listFolders(s.connections, s.extraFolders), [s.connections, s.extraFolders])
  const recent = useMemo(
    () =>
      s.connections
        .filter((c) => c.lastUsedAt)
        .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
        .slice(0, 6),
    [s.connections],
  )

  return {
    connections: s.connections,
    loading: !s.loadError && (s.loading || !s.loaded),
    loadError: s.loadError,
    retryLoad: () => void loadConnectionsOnce(),
    groups,
    folders,
    recent,
    search: s.search,
    setSearch: s.setSearch,
    collapsed: s.collapsed,
    toggleFolder: s.toggleFolder,
    collapseAll: () => s.collapseAll(folders),
    addFolder: s.addFolder,
    removeFolder: s.removeFolder,
    creatingFolder: s.creatingFolder,
    setCreatingFolder: s.setCreatingFolder,
    activeId: active?.id ?? null,
    statusOf: (id: string) => s.statuses[id] ?? 'disconnected',
    errorOf: (id: string) => s.errors[id],
    create: (folder?: string) => showHome({ kind: 'gallery', folder }),
    edit: (c: Connection) => showHome({ kind: 'edit', id: c.id }),
    requestDelete: (c: Connection | null) => dialogs().askDelete(c),
    requestMove: (c: Connection | null) => dialogs().askMove(c),
    ...actions,
  }
}
