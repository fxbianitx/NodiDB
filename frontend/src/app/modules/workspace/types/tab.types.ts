export type TabKind = 'welcome' | 'query' | 'table' | 'settings' | 'er'

export interface Tab {
  id: string
  kind: TabKind
  title: string
  isDirty: boolean
  isPinned: boolean
  connectionId?: string
  payload?: Record<string, unknown>
}

export interface OpenTabInput {
  kind: TabKind
  title: string
  connectionId?: string
  payload?: Record<string, unknown>
}

/** Pestaña cerrada que se puede reabrir (con el SQL que tenía). */
export type ClosedTab = Omit<Tab, 'id' | 'isDirty'>
