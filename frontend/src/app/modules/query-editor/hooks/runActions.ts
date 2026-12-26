import { toastDbError } from '@/app/modules/db-messages'
import { toast } from 'sonner'
import { cancelQuery, runQuery } from '../services/queryService'
import { useQueryRunsStore } from '../state/queryRunsStore'
import { txt } from '../i18n'

const runs = () => useQueryRunsStore.getState()

/** Cancela la ejecución en curso de una pestaña. */
export async function cancelRun(tabId: string): Promise<void> {
  const cur = runs().runs[tabId]
  if (!cur || cur.status !== 'running') return
  runs().patchRun(tabId, cur.runId, { status: 'cancelled', durationMs: Date.now() - cur.startedAt })
  toast(txt.runActions.queryCanceled)
  try {
    await cancelQuery(cur.runId)
  } catch {
    /* la cancelación ya se reflejó en la interfaz */
  }
}

/** Pide la siguiente página de filas de un resultado y la añade al existente. */
export async function loadMoreRows(tabId: string, resultIndex: number): Promise<void> {
  const run = runs().runs[tabId]
  const result = run?.results[resultIndex]
  if (!run || !result || !run.connectionId) return
  try {
    const res = await runQuery({
      runId: crypto.randomUUID(),
      connectionId: run.connectionId,
      database: run.database ?? '',
      sql: result.statement,
      limit: run.limit ?? 1000,
      offset: result.rows.length,
    })
    const page = res.results[0]
    if (page) runs().appendRows(tabId, run.runId, resultIndex, page.rows, page.truncated)
  } catch (e) {
    toastDbError(e, txt.runActions.couldntLoadMoreRows)
  }
}
