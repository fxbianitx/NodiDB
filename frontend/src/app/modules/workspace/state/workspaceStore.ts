import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { connectionScopedStorage, registerConnectionScopedStore } from '@/app/context/connection/connectionScope'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { unsavedRows } from '@/app/modules/table-viewer'
import type { ClosedTab, OpenTabInput, Tab } from '../types/tab.types'
import { findExistingTab, moveTab, pushClosed, removeTabs, sortPinnedFirst } from '../utils/tabUtils'
import { txt } from '../i18n'

/** Pestaña de tabla con filas editadas sin guardar. */
const hasUnsavedRows = (tab: Tab | undefined) => tab?.kind === 'table' && unsavedRows(tab.payload) > 0

interface WorkspaceState {
  tabs: Tab[]
  activeTabId: string | null
  queryCounter: number
  /** Pestaña modificada pendiente de confirmar su cierre. */
  closeRequest: string | null
  /** Pila (máx. 20) de pestañas cerradas, la última arriba. */
  closedStack: ClosedTab[]

  reopenClosed: () => void
  retargetTab: (id: string, connectionId: string, database?: string) => void
  requestClose: (id: string) => void
  cancelClose: () => void
  openTab: (input: OpenTabInput) => string
  newQuery: (connectionId?: string, sql?: string) => string
  closeTab: (id: string) => void
  activateTab: (id: string) => void
  activateAdjacent: (delta: 1 | -1) => void
  closeOthers: (id: string) => void
  closeToRight: (id: string) => void
  closeAll: () => void
  reorderTabs: (fromId: string, toId: string) => void
  togglePin: (id: string) => void
  markDirty: (id: string, dirty: boolean) => void
  renameTab: (id: string, title: string) => void
  /** Cambia título y payload de una pestaña (p. ej. el diagrama del esquema pasa a ser un diagrama guardado). */
  replaceTab: (id: string, patch: Pick<Tab, 'title' | 'payload'>) => void
}

const withClosed = (s: WorkspaceState, next: { tabs: Tab[]; activeTabId: string | null }) => ({
  ...next,
  closedStack: pushClosed(s.closedStack, s.tabs, next.tabs),
})

const patchTab = (tabs: Tab[], id: string, patch: Partial<Tab>) =>
  tabs.map((t) => (t.id === id ? { ...t, ...patch } : t))

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeTabId: null,
      queryCounter: 0,
      closeRequest: null,
      closedStack: [],

      reopenClosed: () => {
        const top = get().closedStack.at(-1)
        if (!top) return
        set((s) => ({ closedStack: s.closedStack.slice(0, -1) }))
        get().openTab({ kind: top.kind, title: top.title, connectionId: top.connectionId, payload: top.payload })
      },

      /** Cambia la conexión de una pestaña (p. ej. cuando la original ya no existe). */
      retargetTab: (id, connectionId, database) =>
        set((s) => ({
          tabs: s.tabs.map((t) =>
            t.id !== id
              ? t
              : {
                  ...t,
                  connectionId,
                  payload: t.payload ? { ...t.payload, connectionId, ...(database !== undefined ? { database } : {}) } : t.payload,
                },
          ),
        })),

      requestClose: (id) => {
        const tab = get().tabs.find((t) => t.id === id)
        if (tab?.isDirty || hasUnsavedRows(tab)) set({ closeRequest: id })
        else get().closeTab(id)
      },
      cancelClose: () => set({ closeRequest: null }),

      openTab: (input) => {
        const existing = findExistingTab(get().tabs, input)
        if (existing) {
          // Reutiliza la pestaña; si cambia la sub-pestaña (view) la actualiza.
          set((s) => ({
            activeTabId: existing.id,
            tabs: input.payload
              ? patchTab(s.tabs, existing.id, {
                  payload: { ...existing.payload, ...input.payload },
                })
              : s.tabs,
          }))
          return existing.id
        }
        const tab: Tab = { id: crypto.randomUUID(), isDirty: false, isPinned: false, ...input }
        set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }))
        return tab.id
      },

      newQuery: (connectionId, sql) => {
        const n = get().queryCounter + 1
        set({ queryCounter: n })
        const connection = connectionId ?? useActiveConnectionStore.getState().active?.id
        return get().openTab({
          kind: 'query',
          title: txt.workspaceStore.query(n),
          connectionId: connection,
          payload: sql ? { sql } : undefined,
        })
      },

      closeTab: (id) =>
        set((s) => {
          const idx = s.tabs.findIndex((t) => t.id === id)
          if (idx < 0) return s
          const neighbor = s.tabs[idx + 1]?.id ?? s.tabs[idx - 1]?.id ?? null
          const next = removeTabs(s.tabs, s.activeTabId, (t) => t.id === id, neighbor)
          return { ...next, closedStack: pushClosed(s.closedStack, s.tabs, next.tabs), closeRequest: null }
        }),

      activateTab: (id) => set((s) => (s.tabs.some((t) => t.id === id) ? { activeTabId: id } : s)),

      activateAdjacent: (delta) =>
        set((s) => {
          if (s.tabs.length === 0) return s
          const idx = s.tabs.findIndex((t) => t.id === s.activeTabId)
          const next = (idx + delta + s.tabs.length) % s.tabs.length
          return { activeTabId: s.tabs[next].id }
        }),

      // Cerrar en grupo no se lleva las tablas con filas sin guardar: se quedan abiertas.
      closeOthers: (id) =>
        set((s) => withClosed(s, removeTabs(s.tabs, s.activeTabId, (t) => t.id !== id && !t.isPinned && !hasUnsavedRows(t), id))),

      closeToRight: (id) =>
        set((s) => {
          const idx = s.tabs.findIndex((t) => t.id === id)
          return withClosed(s, removeTabs(s.tabs, s.activeTabId, (t, i) => i > idx && !t.isPinned && !hasUnsavedRows(t), id))
        }),

      closeAll: () => set((s) => withClosed(s, removeTabs(s.tabs, s.activeTabId, (t) => !t.isPinned && !hasUnsavedRows(t)))),

      reorderTabs: (fromId, toId) => set((s) => ({ tabs: moveTab(s.tabs, fromId, toId) })),

      togglePin: (id) =>
        set((s) => {
          const tab = s.tabs.find((t) => t.id === id)
          if (!tab) return s
          return { tabs: sortPinnedFirst(patchTab(s.tabs, id, { isPinned: !tab.isPinned })) }
        }),

      markDirty: (id, dirty) =>
        set((s) => (s.tabs.find((t) => t.id === id)?.isDirty === dirty ? s : { tabs: patchTab(s.tabs, id, { isDirty: dirty }) })),
      renameTab: (id, title) => set((s) => ({ tabs: patchTab(s.tabs, id, { title }) })),
      replaceTab: (id, patch) => set((s) => ({ tabs: patchTab(s.tabs, id, patch) })),
    }),
    {
      // Por conexión: cada conexión (y cada ventana) tiene sus propias pestañas.
      name: 'appname-workspace',
      storage: connectionScopedStorage,
      partialize: (s) => ({
        tabs: s.tabs,
        activeTabId: s.activeTabId,
        queryCounter: s.queryCounter,
        closedStack: s.closedStack,
      }),
    },
  ),
)

/** Pestañas guardadas antes del almacenamiento por conexión: cada conexión recupera las suyas. */
function legacyTabs(legacy: string, connectionId: string): string | null {
  const data = JSON.parse(legacy) as { state?: { tabs?: Tab[]; activeTabId?: string | null; closedStack?: ClosedTab[] } }
  const st = data.state
  if (!st?.tabs) return null
  const mine = <T extends { connectionId?: string }>(t: T) => !t.connectionId || t.connectionId === connectionId
  const tabs = st.tabs.filter(mine)
  const activeTabId = tabs.some((t) => t.id === st.activeTabId) ? st.activeTabId : (tabs[0]?.id ?? null)
  return JSON.stringify({ ...data, state: { ...st, tabs, activeTabId, closedStack: (st.closedStack ?? []).filter(mine) } })
}

registerConnectionScopedStore(useWorkspaceStore, legacyTabs)
