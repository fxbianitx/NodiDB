import { getLocale, intlLocale } from '@/app/i18n'
import type { DbMessage } from '@/app/api'
import type { RunLogEntry } from '@/app/modules/query-editor'
import { toDbMessage } from '@/app/modules/db-messages'
import { formatDuration, formatNumber } from '@/app/utils/format'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export interface LogLine {
  id: string
  time: string
  statement: string
  /** Resumen (filas, cancelada…) o, si hay `message`, el mensaje estándar del motor. */
  text: string
  tone: 'ok' | 'error' | 'muted'
  message?: DbMessage
  location?: { line: number; column?: number }
}

const head = (sql: string) => sql.replace(/\s+/g, ' ').trim().slice(0, 48)
const time = (ms: number) => new Date(ms).toLocaleTimeString(getLocale() === 'es' ? 'es-ES' : intlLocale())

const noticeLines = (id: string, t: string, statement: string, messages: DbMessage[] = []): LogLine[] =>
  messages.map((m, i) => ({ id: `${id}-m${i}`, time: t, statement, tone: 'muted', text: m.message, message: m }))

/** Registro de ejecución: hora, sentencia y resultado, con los errores y avisos del motor estandarizados. */
export function buildLog(entries: RunLogEntry[]): LogLine[] {
  return entries.flatMap((e): LogLine[] => {
    const t = time(e.startedAt)
    if (e.status === 'error') {
      const err = e.error ?? { message: common.error }
      const location = err.line !== undefined ? { line: err.line, column: err.position } : undefined
      return [
        ...noticeLines(e.runId, t, head(e.sql), err.notices),
        { id: e.runId, time: t, statement: head(e.sql), tone: 'error', text: err.message, message: err.db ?? toDbMessage(err), location },
      ]
    }
    if (e.status === 'cancelled')
      return [{ id: e.runId, time: t, statement: head(e.sql), tone: 'muted', text: txt.buildLog.canceledByTheUser }]
    return e.results.flatMap((r, i) => [
      {
        id: `${e.runId}-${i}`,
        time: t,
        statement: head(r.statement),
        tone: 'ok' as const,
        text: r.hasColumns
          ? txt.buildLog.rowsIn(formatNumber(r.rowCount), formatDuration(r.durationMs))
          : txt.buildLog.rowsAffected(formatNumber(r.rowsAffected ?? 0)),
      },
      ...noticeLines(`${e.runId}-${i}`, t, head(r.statement), r.messages),
    ])
  })
}
