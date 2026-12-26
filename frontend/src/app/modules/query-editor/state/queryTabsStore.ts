import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { connectionScopedStorage, registerConnectionScopedStore } from '@/app/context/connection/connectionScope'
import { onSavedQueries, updateSavedQueryData } from '@/app/modules/saved-queries'
import { getQuerySettings } from '@/app/modules/settings'
import { cancelQuery } from '../services/queryService'
import type { QueryTabState } from '../types/query.types'
import { useQueryRunsStore } from './queryRunsStore'

export interface TabInit {
  connectionId?: string
  sql?: string
  /** Consulta guardada a la que está vinculada la pestaña. */
  savedQueryId?: string
}

interface QueryTabsState {
  tabs: Record<string, QueryTabState>
  ensure: (tabId: string, init: TabInit) => void
  patch: (tabId: string, patch: Partial<QueryTabState>) => void
  markSaved: (tabId: string) => void
  remove: (tabId: string) => void
  /** Elimina el estado de pestañas que ya no existen. */
  prune: (existingTabIds: string[]) => void
}

export const defaultTabState = (tabId: string, init: TabInit = {}): QueryTabState => ({
  tabId,
  sql: init.sql ?? '',
  connectionId: init.connectionId,
  cursor: { line: 1, column: 1 },
  rowLimit: getQuerySettings().defaultRowLimit,
  savedQueryId: init.savedQueryId,
  savedSql: init.savedQueryId ? (init.sql ?? '') : undefined,
})

export const useQueryTabsStore = create<QueryTabsState>()(
  persist(
    (set) => ({
      tabs: {},
      ensure: (tabId, init) =>
        set((s) => (s.tabs[tabId] ? s : { tabs: { ...s.tabs, [tabId]: defaultTabState(tabId, init) } })),
      patch: (tabId, patch) =>
        set((s) => (s.tabs[tabId] ? { tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], ...patch } } } : s)),
      markSaved: (tabId) =>
        set((s) => {
          const t = s.tabs[tabId]
          if (!t) return s
          return { tabs: { ...s.tabs, [tabId]: { ...t, savedSql: t.sql } } }
        }),
      remove: (tabId) =>
        set((s) => {
          const { [tabId]: _gone, ...rest } = s.tabs
          void _gone
          return { tabs: rest }
        }),
      prune: (ids) =>
        set((s) => {
          const keep = Object.fromEntries(Object.entries(s.tabs).filter(([id]) => ids.includes(id)))
          return Object.keys(keep).length === Object.keys(s.tabs).length ? s : { tabs: keep }
        }),
    }),
    {
      name: 'appname-query-tabs',
      storage: connectionScopedStorage,
      partialize: (s) => ({
        tabs: Object.fromEntries(Object.entries(s.tabs).map(([id, t]) => [id, { ...t, selection: undefined }])),
      }),
    },
  ),
)

/** Estado de consultas guardado antes del almacenamiento por conexión: solo el de esta conexión. */
function legacyQueryTabs(legacy: string, connectionId: string): string | null {
  const data = JSON.parse(legacy) as { state?: { tabs?: Record<string, { connectionId?: string }> } }
  if (!data.state?.tabs) return null
  const tabs = Object.fromEntries(Object.entries(data.state.tabs).filter(([, t]) => !t.connectionId || t.connectionId === connectionId))
  return JSON.stringify({ ...data, state: { ...data.state, tabs } })
}

registerConnectionScopedStore(useQueryTabsStore, legacyQueryTabs)

// Una consulta guardada cambió en otra ventana: las pestañas que la muestran sin cambios propios se ponen al día. Las
// que sí los tienen se quedan como están, y al guardar se avisa del conflicto.
onSavedQueries((queries) => {
  const { tabs, patch } = useQueryTabsStore.getState()
  for (const t of Object.values(tabs)) {
    const saved = t.savedQueryId ? queries.find((q) => q.id === t.savedQueryId) : undefined
    if (saved && t.sql === t.savedSql && saved.sql !== t.savedSql) patch(t.tabId, { sql: saved.sql, savedSql: saved.sql })
  }
})

/** API pública: guarda los cambios de una pestaña (actualiza la consulta vinculada, si la hay). */
export async function saveQueryTab(tabId: string): Promise<void> {
  const t = useQueryTabsStore.getState().tabs[tabId]
  if (!t) return
  if (t.savedQueryId) await updateSavedQueryData(t.savedQueryId, { sql: t.sql, expectedSql: t.savedSql })
  useQueryTabsStore.getState().markSaved(tabId)
}
/**
 * API pública: olvida el estado de las pestañas cerradas, incluidas sus filas de resultados (si no, cada pestaña
 * cerrada dejaría hasta 10.000 filas en memoria hasta cerrar la ventana). Si alguna seguía ejecutando, se
 * cancela en el servidor y queda en el historial como cancelada.
 */
export function pruneQueryTabs(ids: string[]): void {
  useQueryTabsStore.getState().prune(ids)
  const runs = useQueryRunsStore.getState()
  const keep = new Set(ids)
  for (const run of Object.values(runs.runs)) {
    if (keep.has(run.tabId) || run.status !== 'running') continue
    runs.patchRun(run.tabId, run.runId, { status: 'cancelled', durationMs: Date.now() - run.startedAt })
    void cancelQuery(run.runId).catch(() => {})
  }
  useQueryRunsStore.getState().prune(ids)
}

/** API pública: SQL y base de una pestaña (para reabrirla tras cerrarla). */
export const getQueryTabSnapshot = (tabId: string): { sql: string; database?: string } | undefined => {
  const t = useQueryTabsStore.getState().tabs[tabId]
  return t ? { sql: t.sql, database: t.database } : undefined
}
