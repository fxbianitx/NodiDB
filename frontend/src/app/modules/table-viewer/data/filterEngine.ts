import type { TableFilter } from '../types/table-viewer.types'

const NUMERIC = /int|numeric|decimal|float|double|real|serial|money/i
const unquote = (s: string) => s.trim().replace(/^'(.*)'$/s, '$1').replace(/''/g, "'")

const likeRegex = (pattern: string, ci: boolean) =>
  new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`, ci ? 'is' : 's')

/** Evalúa un filtro contra el valor de una celda (solo para los mocks). */
export function matchesFilter(value: unknown, f: TableFilter, dataType: string): boolean {
  if (f.operator === 'IS NULL') return value === null || value === undefined
  if (f.operator === 'IS NOT NULL') return value !== null && value !== undefined
  if (value === null || value === undefined) return false
  const numeric = NUMERIC.test(dataType)
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const cmp = (a: string): number => (numeric ? Number(text) - Number(a) : text.localeCompare(a))
  const list = () => f.value.split(',').map((s) => unquote(s)).filter(Boolean)

  switch (f.operator) {
    case '=': return cmp(unquote(f.value)) === 0
    case '<>': return cmp(unquote(f.value)) !== 0
    case '>': return cmp(unquote(f.value)) > 0
    case '<': return cmp(unquote(f.value)) < 0
    case '>=': return cmp(unquote(f.value)) >= 0
    case '<=': return cmp(unquote(f.value)) <= 0
    case 'LIKE': return likeRegex(unquote(f.value), false).test(text)
    case 'ILIKE': return likeRegex(unquote(f.value), true).test(text)
    case 'IN': return list().some((v) => cmp(v) === 0)
    case 'NOT IN': return !list().some((v) => cmp(v) === 0)
    case 'BETWEEN': return cmp(unquote(f.value)) >= 0 && cmp(unquote(f.value2 ?? '')) <= 0
    default: return true
  }
}

const OP = /^("?[\w]+"?)\s*(<>|!=|>=|<=|=|>|<|NOT\s+IN|IN|ILIKE|LIKE|IS\s+NOT\s+NULL|IS\s+NULL|BETWEEN)\s*([\s\S]*)$/i

/** Interpreta un WHERE sencillo escrito a mano: condiciones unidas por AND. */
export function parseRawWhere(raw: string): TableFilter[] {
  const pieces = raw.replace(/^\s*where\s+/i, '').split(/\s+AND\s+/i)
  const merged: string[] = []
  for (const p of pieces) {
    const last = merged[merged.length - 1]
    if (last && /\bBETWEEN\s+\S+$/i.test(last)) merged[merged.length - 1] = `${last} AND ${p}`
    else merged.push(p)
  }
  return merged.map((cond, i) => {
    const m = OP.exec(cond.trim())
    if (!m) throw new Error(`syntax error at or near "${cond.trim().slice(0, 20)}"`)
    const op = m[2].toUpperCase().replace(/\s+/g, ' ').replace('!=', '<>') as TableFilter['operator']
    const between = op === 'BETWEEN' ? m[3].split(/\s+AND\s+/i) : null
    return { id: `raw-${i}`, column: m[1].replace(/"/g, ''), operator: op, value: between ? between[0] : m[3].trim().replace(/^\(|\)$/g, ''), value2: between?.[1] }
  })
}
