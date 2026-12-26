import { useState } from 'react'
import { toast } from 'sonner'
import { explainPrefixOf, type Connection } from '@/app/modules/connections'
import { getQuerySettings } from '@/app/modules/settings'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { isProduction, isSensitive } from '@/app/utils/connection'
import { estimateQuery, QueryRunError, runQuery } from '../services/queryService'
import { useQueryRunsStore } from '../state/queryRunsStore'
import type { BlockedStatement, QueryEstimate, QueryRun, RunMode } from '../types/query.types'
import { findBlockedStatement } from '../utils/readOnlyGuard'
import { rolledBackNotice } from '../utils/rolledBack'
import { confirmationFor, type RunConfirmation } from '../utils/riskGuard'
import { splitStatements } from '../utils/sqlScan'
import { cancelRun } from './runActions'
import { useElapsed } from './useElapsed'
import type { QueryTabApi } from './useQueryTab'
import { useStatementAtCursor } from './useStatementAtCursor'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Options {
  tab: QueryTabApi
  connection?: Connection
}

const runs = () => useQueryRunsStore.getState()

/** Lo que espera confirmación: escrituras peligrosas o una consulta que recorrerá muchas filas. */
export type PendingRun = { sql: string } & (RunConfirmation | { kind: 'heavy'; estimate: QueryEstimate })

/** El plan no debe frenar la ejecución: si tarda o falla, se ejecuta sin aviso. */
const ESTIMATE_TIMEOUT_MS = 3000

async function heavyEstimate(connectionId: string, database: string | undefined, sql: string, threshold: number): Promise<QueryEstimate | null> {
  if (splitStatements(sql).length !== 1 || /^\s*explain\b/i.test(sql)) return null
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), ESTIMATE_TIMEOUT_MS))
  const estimate = await Promise.race([estimateQuery(connectionId, database, sql).catch(() => null), timeout])
  return estimate && estimate.scannedRows >= threshold ? estimate : null
}

/** Se quedó sin guardar algo que parecía hecho: que se vea aunque el resultado abierto sea otro. */
const warnRolledBack = (message: string | undefined) => void (message && toast.warning(message, { duration: 12_000 }))

/** Ejecutar todo / selección / sentencia actual / EXPLAIN, cancelar y tiempo en vivo. */
export function useRunQuery({ tab, connection }: Options) {
  const { state } = tab
  const tabId = state.tabId
  const run = useQueryRunsStore((s) => s.runs[tabId])
  const [blocked, setBlocked] = useState<BlockedStatement | null>(null)
  const statement = useStatementAtCursor(state.sql, state.cursor)
  const running = run?.status === 'running'
  const hasSelection = Boolean(state.selection?.trim())
  const elapsedMs = useElapsed(run)

  const [pending, setPending] = useState<PendingRun | null>(null)

  const execute = async (sql: string, confirmed = false) => {
    if (!sql.trim()) return void toast.warning(txt.useRunQuery.theresNoSqlToRun)
    if (!state.connectionId || !connection) return void toast.warning(txt.useRunQuery.selectAConnection)
    if (connection.readOnly) {
      const hit = findBlockedStatement(sql)
      if (hit) return void setBlocked(hit)
    }
    const settings = getQuerySettings()
    const database = state.database ?? connection.database
    if (!confirmed) {
      const production = isProduction(connection)
      const risk = confirmationFor(sql, { production, confirmProduction: settings.confirmProduction, confirmDestructive: settings.confirmDestructive })
      if (risk) return void setPending({ sql, ...risk })
      if (settings.warnHeavyQueries && isSensitive(connection)) {
        const estimate = await heavyEstimate(state.connectionId, database, sql, settings.heavyQueryRows)
        if (estimate) return void setPending({ sql, kind: 'heavy', estimate })
      }
    }
    const runId = crypto.randomUUID()
    // Si el panel de resultados estaba cerrado, se abre para que se vea el resultado.
    useLayoutStore.getState().showBottomPanel('results')
    runs().setRun({ runId, tabId, sql, status: 'running', startedAt: Date.now(), results: [], connectionId: state.connectionId, connectionName: connection.name, connectionColor: connection.color, database, limit: state.rowLimit })
    const finish = (patch: Partial<QueryRun>) => {
      const cur = runs().runs[tabId]
      if (!cur || cur.runId !== runId || cur.status !== 'running') return // cancelada o reemplazada
      runs().patchRun(tabId, runId, { ...patch, durationMs: Date.now() - cur.startedAt })
    }
    try {
      const res = await runQuery({ runId, connectionId: state.connectionId, database, sql, limit: state.rowLimit, timeoutSec: connection.queryTimeoutSec || settings.queryTimeoutSec })
      finish({ status: 'success', results: res.results })
      warnRolledBack(rolledBackNotice(res.results))
    } catch (e) {
      const error = e instanceof QueryRunError ? e.info : { message: e instanceof Error ? e.message : common.unknownError }
      finish({ status: 'error', error })
      warnRolledBack(rolledBackNotice([], 'notices' in error ? error.notices : undefined))
    }
  }

  const sqlFor = (mode: RunMode): string => {
    const selection = state.selection?.trim() ? state.selection : undefined
    if (mode === 'selection') return selection ?? ''
    if (mode === 'current') return statement?.text ?? ''
    if (mode === 'explain') return `${explainPrefixOf(connection?.engine) ?? 'EXPLAIN'} ${selection ?? statement?.text ?? state.sql}`
    return state.sql
  }

  return {
    run: run as QueryRun | undefined,
    running,
    hasSelection,
    elapsedMs,
    blocked,
    pending,
    confirmPending: () => {
      const sql = pending?.sql
      setPending(null)
      if (sql) void execute(sql, true)
    },
    cancelPending: () => setPending(null),
    isProduction: Boolean(connection && isProduction(connection)),
    closeBlocked: () => setBlocked(null),
    runMode: (mode: RunMode) => void execute(sqlFor(mode)),
    /** Comportamiento de ⌘↵ y del botón principal: selección si existe, si no todo. */
    runDefault: () => void execute(sqlFor(hasSelection ? 'selection' : 'all')),
    cancel: () => cancelRun(tabId),
  }
}

export type RunQueryApi = ReturnType<typeof useRunQuery>
