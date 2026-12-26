import { addHistoryEntry } from '@/app/modules/history'
import { getQuerySettings } from '@/app/modules/settings'
import type { QueryRun } from '../types/query.types'
import { useQueryRunsStore } from './queryRunsStore'
import { common } from '@/app/i18n'

function rowCountOf(run: QueryRun): number | undefined {
  const last = run.results[run.results.length - 1]
  if (!last) return undefined
  return last.columns.length > 0 ? last.rows.length : (last.rowsAffected ?? undefined)
}

/**
 * Cada ejecución terminada (correcta, con error o cancelada) añade una entrada al historial.
 * Se observa el store de ejecuciones, así cubre cualquier vía de finalización.
 */
useQueryRunsStore.subscribe((state, prev) => {
  const settings = getQuerySettings()
  if (!settings.saveHistory) return
  for (const [tabId, run] of Object.entries(state.runs)) {
    const before = prev.runs[tabId]
    const justFinished = run.status !== 'running' && run.status !== 'idle' && (before?.runId !== run.runId || before.status === 'running')
    if (!justFinished || !run.connectionId) continue
    void addHistoryEntry(
      {
        id: crypto.randomUUID(),
        sql: run.sql,
        connectionId: run.connectionId,
        connectionName: run.connectionName ?? common.connection,
        connectionColor: run.connectionColor ?? 'gray',
        database: run.database ?? '',
        executedAt: new Date(run.startedAt).toISOString(),
        durationMs: run.durationMs ?? 0,
        status: run.status === 'success' ? 'success' : run.status === 'error' ? 'error' : 'cancelled',
        rowCount: run.status === 'success' ? rowCountOf(run) : undefined,
        errorMessage: run.error?.message,
      },
      settings.maxHistory,
    )
  }
})
