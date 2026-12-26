import type { CellFilterOperator, ClientCellFilter } from '../types/results.types'
import { cellToText } from './formatCell'

const isNull = (v: unknown) => v === null || v === undefined

/** Semántica SQL: "=" y "<>" no incluyen NULL. */
export function matchCellFilter(value: unknown, f: ClientCellFilter): boolean {
  switch (f.operator) {
    case 'IS NULL': return isNull(value)
    case 'IS NOT NULL': return !isNull(value)
    case '=': return !isNull(value) && cellToText(value) === cellToText(f.value)
    default: return !isNull(value) && cellToText(value) !== cellToText(f.value)
  }
}

export const cellFilterOperator = (value: unknown, kind: 'equal' | 'exclude'): CellFilterOperator =>
  isNull(value) ? (kind === 'equal' ? 'IS NULL' : 'IS NOT NULL') : kind === 'equal' ? '=' : '<>'

/** Texto de la píldora: "status = paid", "total ≠ 10", "notes IS NULL". */
export function describeCellFilter(f: ClientCellFilter, columnName: string): string {
  if (f.operator === 'IS NULL' || f.operator === 'IS NOT NULL') return `${columnName} ${f.operator}`
  const text = cellToText(f.value)
  return `${columnName} ${f.operator === '=' ? '=' : '≠'} ${text.length > 24 ? `${text.slice(0, 24)}…` : text}`
}
