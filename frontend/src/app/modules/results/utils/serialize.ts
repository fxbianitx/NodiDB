import type { ExportFormat, TabularData } from '../types/results.types'
import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import { singleTable } from '@/app/modules/query-editor'
import { quoteName, quotePath } from '@/app/utils/sqlName'
import { tableParts } from './fileExport'
import { cellToText } from './formatCell'
import { sqlLiteral } from './sqlValue'
import { txt } from '../i18n'

const csvCell = (v: unknown) => {
  const t = cellToText(v)
  return /[",\n\r\t]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

export const toTsv = ({ rows }: TabularData) => rows.map((r) => r.map((v) => cellToText(v).replace(/[\t\n\r]+/g, ' ')).join('\t')).join('\n')

export const toTsvWithHeader = (data: TabularData) => [data.columns.map((c) => c.name).join('\t'), toTsv(data)].join('\n')

export const toCsv = ({ columns, rows }: TabularData) =>
  [columns.map((c) => csvCell(c.name)).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n')

/** Nombres sin repetir (`x`, `x_2`…): en un objeto, la segunda columna `x` taparía a la primera. Igual que el backend. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set(names)
  const seen = new Set<string>()
  return names.map((name) => {
    if (!seen.has(name)) {
      seen.add(name)
      return name
    }
    let n = 2
    while (used.has(`${name}_${n}`)) n++
    used.add(`${name}_${n}`)
    return `${name}_${n}`
  })
}

export const toJson = ({ columns, rows }: TabularData) =>
  JSON.stringify(rows.map((r) => Object.fromEntries(uniqueNames(columns.map((c) => c.name)).map((name, i) => [name, r[i] ?? null]))), null, 2)

export function toMarkdown({ columns, rows }: TabularData): string {
  const esc = (v: unknown) => cellToText(v).replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const header = `| ${columns.map((c) => esc(c.name)).join(' | ')} |`
  const sep = `| ${columns.map(() => '---').join(' | ')} |`
  return [header, sep, ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`)].join('\n')
}

export function toInsert({ columns, rows }: TabularData, table: string, engine?: DatabaseEngine): string {
  const cols = columns.map((c) => quoteName(c.name, engine)).join(', ')
  const target = quotePath(tableParts(table), engine)
  return rows.map((r) => `INSERT INTO ${target} (${cols}) VALUES (${r.map((v, i) => sqlLiteral(v, columns[i].dataType, engine)).join(', ')});`).join('\n')
}

export function serialize(format: ExportFormat, data: TabularData, table = txt.serialize.defaultTable, engine?: DatabaseEngine): string {
  switch (format) {
    case 'csv': return toCsv(data)
    case 'json': return toJson(data)
    case 'markdown': return toMarkdown(data)
    case 'insert': return toInsert(data, table, engine)
    case 'tsvHeader': return toTsvWithHeader(data)
    default: return toTsv(data)
  }
}

export const FORMAT_META: Record<ExportFormat, { ext: string; mime: string; label: string }> = {
  csv: { ext: 'csv', mime: 'text/csv', label: 'CSV' },
  json: { ext: 'json', mime: 'application/json', label: 'JSON' },
  markdown: { ext: 'md', mime: 'text/markdown', label: 'Markdown' },
  insert: { ext: 'sql', mime: 'text/plain', label: 'INSERT' },
  tsv: { ext: 'tsv', mime: 'text/tab-separated-values', label: 'TSV' },
  tsvHeader: { ext: 'tsv', mime: 'text/tab-separated-values', get label() { return txt.serialize.tsvWithHeader } },
}

/**
 * Tabla para generar los INSERT: solo si la consulta lee de UNA. Con varias (JOIN, UNION, subconsultas) las columnas
 * no son de ninguna en concreto, y el INSERT no podría funcionar: se deja un nombre genérico.
 */
export const guessTableName = (statement: string): string => singleTable(statement) ?? txt.serialize.defaultTable
