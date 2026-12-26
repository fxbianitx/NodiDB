import type { DbMessage } from '@/app/api'
import { APP_VERSION } from '@/app/modules/settings'
import { txt } from '../i18n'
import { explain, SEVERITY_LABEL, showsOriginal } from './explain'

/** El mensaje entero en texto, para pegarlo al pedir ayuda. Sin la consulta ni datos de la conexión. */
export function helpText(m: DbMessage, location?: { line: number; column?: number }): string {
  const e = explain(m)
  const t = txt.dbMessageCard
  const table = m.schema && m.table && !m.table.includes('.') ? `${m.schema}.${m.table}` : m.table
  const fields: [string, string | undefined][] = [
    [t.detail, m.detail],
    [t.hint, m.hint],
    [m.column ? t.column : t.table, [table, m.column].filter(Boolean).join('.') || undefined],
    [t.constraint, m.constraint],
    [t.type, m.dataType],
    [t.position, location && `${t.line} ${location.line}${location.column ? t.columnSuffix(location.column) : ''}`],
    [t.context, m.context],
  ]
  return [
    `${SEVERITY_LABEL[m.severity]}${m.code ? ` ${m.code}` : ''} · ${m.engine} · NodiDB ${APP_VERSION}`,
    e.title,
    showsOriginal(m, e) ? m.message : e.explanation,
    ...fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
  ].join('\n')
}
