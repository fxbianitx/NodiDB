import { create } from 'zustand'
import type { QueryRun, RunLogEntry } from '../types/query.types'

const HISTORY_CAP = 100

interface RunsState {
  /** Última ejecución por pestaña (en memoria). */
  runs: Record<string, QueryRun>
  /** Registro ligero de ejecuciones terminadas, por pestaña. */
  history: Record<string, RunLogEntry[]>
  setRun: (run: QueryRun) => void
  patchRun: (tabId: string, runId: string, patch: Partial<QueryRun>) => void
  appendRows: (tabId: string, runId: string, resultIndex: number, rows: unknown[][], truncated: boolean) => void
  clearHistory: (tabId: string) => void
  /** Olvida los resultados y el registro de las pestañas que ya no existen (libera sus filas). */
  prune: (existingTabIds: string[]) => void
}

const toLogEntry = (r: QueryRun): RunLogEntry => ({
  runId: r.runId, sql: r.sql, status: r.status, startedAt: r.startedAt, durationMs: r.durationMs, error: r.error,
  results: r.results.map((x) => ({
    statement: x.statement, rowCount: x.rows.length, hasColumns: x.columns.length > 0,
    rowsAffected: x.rowsAffected, durationMs: x.durationMs, messages: x.messages,
  })),
})

export const useQueryRunsStore = create<RunsState>((set) => ({
  runs: {},
  history: {},
  setRun: (run) => set((s) => ({ runs: { ...s.runs, [run.tabId]: run } })),
  patchRun: (tabId, runId, patch) =>
    set((s) => {
      const cur = s.runs[tabId]
      if (!cur || cur.runId !== runId) return s
      const merged = { ...cur, ...patch }
      const finished = patch.status !== undefined && patch.status !== 'running'
      return {
        runs: { ...s.runs, [tabId]: merged },
        history: finished ? { ...s.history, [tabId]: [...(s.history[tabId] ?? []), toLogEntry(merged)].slice(-HISTORY_CAP) } : s.history,
      }
    }),
  appendRows: (tabId, runId, idx, rows, truncated) =>
    set((s) => {
      const cur = s.runs[tabId]
      if (!cur || cur.runId !== runId || !cur.results[idx]) return s
      const results = cur.results.map((r, i) => (i === idx ? { ...r, rows: r.rows.concat(rows), truncated } : r))
      return { runs: { ...s.runs, [tabId]: { ...cur, results } } }
    }),
  clearHistory: (tabId) => set((s) => ({ history: { ...s.history, [tabId]: [] } })),
  prune: (ids) =>
    set((s) => {
      const keep = new Set(ids)
      const pick = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([id]) => keep.has(id)))
      const gone = Object.keys(s.runs).some((id) => !keep.has(id)) || Object.keys(s.history).some((id) => !keep.has(id))
      return gone ? { runs: pick(s.runs), history: pick(s.history) } : s
    }),
}))
