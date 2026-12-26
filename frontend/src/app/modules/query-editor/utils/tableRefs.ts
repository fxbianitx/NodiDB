import { maskSql } from './sqlScan'

export interface TableRef {
  ref: string
  alias?: string
}

/** Un nombre: suelto, o entre las comillas de cualquier motor (`"Año fiscal"`, `` `order` ``, `[User]`). */
const NAME = '(?:"[^"]+"|`[^`]+`|\\[[^\\]]+\\]|[\\p{L}_][\\p{L}\\p{N}_$]*)'
const STOP = /^(on|where|join|left|right|inner|outer|cross|full|group|order|limit|offset|fetch|for|union|intersect|except|using|having|natural|window)$/i
const REFS = new RegExp(`\\b(?:from|join)\\s+(${NAME}(?:\\s*\\.\\s*${NAME}){0,2})(?:\\s+(?:as\\s+)?(${NAME}))?`, 'giu')
/** Lo que hay justo antes del cursor si se está escribiendo tras un punto: `"Año fiscal".no` → `"Año fiscal"`. */
const QUALIFIER = new RegExp(`(${NAME})\\.[\\p{L}\\p{N}_$]*$`, 'u')

export const unquote = (name: string): string => name.replace(/["`[\]]/g, '').replace(/\s*\.\s*/g, '.')

/** Tablas y alias de FROM/JOIN: `FROM orders o JOIN customers AS c` → [{orders,o},{customers,c}]. */
export function parseTableRefs(sql: string): TableRef[] {
  const refs: TableRef[] = []
  for (const m of maskSql(sql, true).matchAll(REFS)) {
    refs.push({ ref: unquote(m[1]), alias: m[2] && !STOP.test(m[2]) ? unquote(m[2]) : undefined })
  }
  return refs
}

export const qualifierBefore = (text: string): string | undefined => {
  const name = QUALIFIER.exec(text)?.[1]
  return name && unquote(name)
}

/** La única tabla de la que lee la consulta, o undefined si hay más de una fuente (JOIN, coma, UNION, subconsulta). */
export function singleTable(sql: string): string | undefined {
  const masked = maskSql(sql, true)
  const refs = [...masked.matchAll(REFS)]
  if (refs.length !== 1 || /\b(join|union|intersect|except|minus)\b/i.test(maskSql(sql))) return undefined
  const [m] = refs
  const alias = m[2] && !STOP.test(m[2]) ? m[0].length : m[0].length - (m[2]?.length ?? 0)
  const rest = masked.slice(m.index + alias).trimStart()
  // `FROM a, b` o `FROM generate_series(…)`.
  return rest.startsWith(',') || rest.startsWith('(') ? undefined : unquote(m[1])
}
