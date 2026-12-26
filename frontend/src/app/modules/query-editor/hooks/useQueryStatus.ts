import { useQueryRunsStore } from '../state/queryRunsStore'
import { useQueryTabsStore } from '../state/queryTabsStore'
import type { CursorPosition, QueryRun, RunLogEntry } from '../types/query.types'

const NO_HISTORY: RunLogEntry[] = []

export interface QueryStatus {
  cursor: CursorPosition
  run?: QueryRun
  /** Filas del último resultado. */
  rows: number | null
  history: RunLogEntry[]
}

/** Cursor y última ejecución de una pestaña, para la StatusBar y el BottomPanel. */
export function useQueryStatus(tabId: string | null): QueryStatus | null {
  const tab = useQueryTabsStore((s) => (tabId ? s.tabs[tabId] : undefined))
  const run = useQueryRunsStore((s) => (tabId ? s.runs[tabId] : undefined))
  const history = useQueryRunsStore((s) => (tabId ? s.history[tabId] : undefined)) ?? NO_HISTORY
  if (!tabId) return null
  const last = run?.results[run.results.length - 1]
  return { cursor: tab?.cursor ?? { line: 1, column: 1 }, run, rows: last ? (last.columns.length ? last.rows.length : last.rowsAffected) : null, history }
}
