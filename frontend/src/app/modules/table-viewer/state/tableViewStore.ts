import { useCallback } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { deferredStorage } from '@/app/utils/deferredStorage'

/**
 * Estado de cada tabla abierta (sub-pestaña, página, orden, filtros…), guardado en local:
 * al volver a la pestaña o al reiniciar la app se recupera tal como se dejó.
 */
type ViewState = Record<string, unknown>

interface TableViewStore {
  views: Record<string, ViewState>
  /** Claves de la más reciente a la más antigua (para descartar las viejas). */
  order: string[]
  patch: (key: string, field: string, value: unknown) => void
}

const MAX_TABLES = 100

export const useTableViewStore = create<TableViewStore>()(
  persist(
    (set) => ({
      views: {},
      order: [],
      patch: (key, field, value) =>
        set((s) => {
          const order = [key, ...s.order.filter((k) => k !== key)]
          const views = { ...s.views, [key]: { ...s.views[key], [field]: value } }
          for (const old of order.splice(MAX_TABLES)) delete views[old]
          return { views, order }
        }),
    }),
    { name: 'nodidb.table-views', storage: createJSONStorage(() => deferredStorage) },
  ),
)

export const tableViewKey = (t: { connectionId: string; database: string; schema: string; table: string }) =>
  `${t.connectionId}|${t.database}|${t.schema}|${t.table}`

/** Como useState, pero guardado por tabla en `useTableViewStore`. */
export function useTableViewState<T>(key: string, field: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const stored = useTableViewStore((s) => s.views[key]?.[field]) as T | undefined
  const value = stored === undefined ? initial : stored
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const prev = (useTableViewStore.getState().views[key]?.[field] as T | undefined) ?? initial
      useTableViewStore.getState().patch(key, field, typeof v === 'function' ? (v as (p: T) => T)(prev) : v)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, field],
  )
  return [value, set]
}
