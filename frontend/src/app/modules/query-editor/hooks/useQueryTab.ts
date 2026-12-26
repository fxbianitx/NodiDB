import { useCallback, useEffect, useRef } from 'react'
import { defaultTabState, useQueryTabsStore, type TabInit } from '../state/queryTabsStore'
import type { CursorPosition } from '../types/query.types'

/** Estado de una pestaña de consulta: SQL, conexión, base, cursor y selección. */
export function useQueryTab(tabId: string, init: TabInit, onDirtyChange?: (dirty: boolean) => void) {
  const stored = useQueryTabsStore((s) => s.tabs[tabId])
  const ensure = useQueryTabsStore((s) => s.ensure)
  const patch = useQueryTabsStore((s) => s.patch)
  const markSaved = useQueryTabsStore((s) => s.markSaved)
  const state = stored ?? defaultTabState(tabId, init)

  useEffect(() => ensure(tabId, init), [tabId, ensure]) // eslint-disable-line react-hooks/exhaustive-deps

  // Modificada: tiene una consulta guardada asociada y el SQL cambió desde que se guardó.
  const isDirty = Boolean(state.savedQueryId) && state.sql !== state.savedSql
  const dirtyCallback = useRef(onDirtyChange)
  dirtyCallback.current = onDirtyChange
  const lastReported = useRef<boolean | null>(null)
  useEffect(() => {
    if (lastReported.current === isDirty) return
    lastReported.current = isDirty
    dirtyCallback.current?.(isDirty)
  }, [isDirty])

  return {
    state,
    isDirty,
    setSql: useCallback((sql: string) => patch(tabId, { sql }), [patch, tabId]),
    setCursor: useCallback(
      (cursor: CursorPosition, selection?: string) => patch(tabId, { cursor, selection }),
      [patch, tabId],
    ),
    setConnection: useCallback(
      (connectionId: string, database?: string) => patch(tabId, { connectionId, database }),
      [patch, tabId],
    ),
    setDatabase: useCallback((database: string) => patch(tabId, { database }), [patch, tabId]),
    setRowLimit: useCallback((rowLimit: number | null) => patch(tabId, { rowLimit }), [patch, tabId]),
    save: useCallback(() => markSaved(tabId), [markSaved, tabId]),
    /** Vincula la pestaña a una consulta guardada. */
    link: useCallback((savedQueryId: string, sql: string) => patch(tabId, { savedQueryId, savedSql: sql }), [patch, tabId]),
  }
}

export type QueryTabApi = ReturnType<typeof useQueryTab>
