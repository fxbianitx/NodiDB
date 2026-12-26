import { useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import * as service from '../services/savedQueriesService'
import { useSavedDialogsStore } from '../state/savedDialogsStore'
import { useSavedQueriesStore } from '../state/savedQueriesStore'
import { onSavedQueriesChangedElsewhere } from '../state/savedQueriesSync'
import type { SavedQuery, SavedQueryDraft, SavedQueryPatch } from '../types/saved-query.types'
import { groupSaved, listFolders } from '../utils/grouping'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const store = () => useSavedQueriesStore.getState()
const msg = (e: unknown) => (e instanceof Error ? e.message : common.unknownError)

async function loadOnce() {
  if (store().loaded || store().loading) return
  store().setLoading(true)
  try {
    store().setQueries(await service.listSavedQueries())
  } catch (e) {
    store().setLoadError(msg(e))
  }
}

// Otra ventana cambió algo: se vuelve a pedir la lista. Si falla, se reintentará con el siguiente aviso.
onSavedQueriesChangedElsewhere(() => void service.listSavedQueries().then(store().setQueries, () => {}))

/** API pública: avisa con la lista cada vez que cambia, aquí o en otra ventana. */
export const onSavedQueries = (listener: (queries: SavedQuery[]) => void): (() => void) =>
  useSavedQueriesStore.subscribe((s, prev) => s.queries !== prev.queries && listener(s.queries))

/** API pública: crea una consulta guardada. */
export async function saveQueryToLibrary(draft: SavedQueryDraft): Promise<SavedQuery> {
  const saved = await service.createSavedQuery(draft)
  store().upsert(saved)
  return saved
}

/** API pública: actualiza una consulta guardada (p. ej. ⌘S en una pestaña vinculada). */
export async function updateSavedQueryData(id: string, patch: SavedQueryPatch): Promise<SavedQuery> {
  const saved = await service.updateSavedQuery(id, patch)
  store().upsert(saved)
  return saved
}

/** Consultas guardadas: lista, búsqueda, carpetas y acciones. */
export function useSavedQueries() {
  const s = useSavedQueriesStore()
  const dialogs = useSavedDialogsStore.getState

  useEffect(() => {
    void loadOnce()
  }, [])

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast.success(ok)
    } catch (e) {
      toast.error(msg(e))
    }
  }

  // Cada ventana trabaja con una conexión: solo sus consultas y las que no tienen conexión (genéricas).
  const activeId = useActiveConnectionStore((st) => st.active?.id)
  const mine = useMemo(() => s.queries.filter((q) => !q.connectionId || q.connectionId === activeId), [s.queries, activeId])
  const groups = useMemo(() => groupSaved(mine, s.extraFolders, s.search), [mine, s.extraFolders, s.search])
  const folders = useMemo(() => listFolders(s.queries, s.extraFolders), [s.queries, s.extraFolders])

  return {
    queries: mine,
    loading: !s.loaded && !s.loadError,
    loadError: s.loadError,
    retryLoad: () => void loadOnce(),
    groups, folders, search: s.search, setSearch: s.setSearch,
    collapsed: s.collapsed, toggleFolder: s.toggleFolder,
    renamingId: s.renamingId, startRename: s.setRenaming,
    rename: (q: SavedQuery, name: string) => {
      s.setRenaming(null)
      const clean = name.trim()
      if (clean && clean !== q.name) void run(() => updateSavedQueryData(q.id, { name: clean }))
    },
    duplicate: (q: SavedQuery) =>
      run(() => saveQueryToLibrary({ name: common.copyOf(q.name), sql: q.sql, folder: q.folder, description: q.description, connectionId: q.connectionId }), txt.useSavedQueries.queryDuplicated),
    move: (q: SavedQuery, folder: string) => {
      s.addFolder(folder)
      return run(() => updateSavedQueryData(q.id, { folder }), common.movedTo(folder))
    },
    remove: (q: SavedQuery) => run(async () => { await service.deleteSavedQuery(q.id); s.remove(q.id) }, txt.useSavedQueries.queryDeleted),
    copySql: (q: SavedQuery) => run(() => navigator.clipboard.writeText(q.sql), common.sqlCopied),
    requestDelete: (q: SavedQuery) => dialogs().askDelete(q),
    requestMove: (q: SavedQuery) => dialogs().askMove(q),
  }
}
