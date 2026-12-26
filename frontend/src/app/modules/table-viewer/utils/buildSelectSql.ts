import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import { quoteName, quotePath, quoteText } from '@/app/utils/sqlName'
import { NO_VALUE_OPERATORS } from '../constants/viewer.constants'
import type { OrderBy, TableFilter } from '../types/table-viewer.types'

export interface ColumnTypeLookup {
  (column: string): string | undefined
}

const NUMERIC = /int|numeric|decimal|float|double|real|serial|money/i

/** Literal SQL: números sin comillas en columnas numéricas, texto con comillas simples escapadas. */
export function sqlValue(raw: string, dataType?: string, engine?: DatabaseEngine): string {
  const v = raw.trim()
  const numeric = /^-?\d+(\.\d+)?$/.test(v)
  if (numeric && (!dataType || NUMERIC.test(dataType))) return v
  if (dataType && /bool/i.test(dataType) && /^(true|false)$/i.test(v)) return v.toUpperCase()
  return quoteText(raw, engine)
}

const splitList = (raw: string) => raw.split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean)

export function conditionSql(f: TableFilter, typeOf: ColumnTypeLookup, engine?: DatabaseEngine): string {
  const col = quoteName(f.column, engine)
  const type = typeOf(f.column)
  if (NO_VALUE_OPERATORS.includes(f.operator)) return `${col} ${f.operator}`
  if (f.operator === 'BETWEEN') return `${col} BETWEEN ${sqlValue(f.value, type, engine)} AND ${sqlValue(f.value2 ?? '', type, engine)}`
  if (f.operator === 'IN' || f.operator === 'NOT IN')
    return `${col} ${f.operator} (${splitList(f.value).map((v) => sqlValue(v, type, engine)).join(', ')})`
  return `${col} ${f.operator} ${sqlValue(f.value, type, engine)}`
}

export interface SelectSqlInput {
  schema: string
  table: string
  filters: TableFilter[]
  rawWhere?: string | null
  orderBy?: OrderBy | null
  limit: number
  offset: number
}

/** SELECT de vista previa a partir de filtros, orden y paginación. */
export function buildSelectSql(input: SelectSqlInput, typeOf: ColumnTypeLookup = () => undefined, engine?: DatabaseEngine): string {
  const parts = [`SELECT * FROM ${quotePath([input.schema, input.table], engine)}`]
  const raw = input.rawWhere?.trim().replace(/^where\s+/i, '').replace(/;+$/, '')
  if (raw) parts.push(`WHERE ${raw}`)
  else if (input.filters.length) parts.push(`WHERE ${input.filters.map((f) => conditionSql(f, typeOf, engine)).join(' AND ')}`)
  if (input.orderBy) parts.push(`ORDER BY ${quoteName(input.orderBy.column, engine)} ${input.orderBy.direction.toUpperCase()}`)
  parts.push(`LIMIT ${input.limit} OFFSET ${input.offset}`)
  return `${parts.join(' ')};`
}
