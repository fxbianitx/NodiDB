import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import { quoteText } from '@/app/utils/sqlName'
import { hasRoundedNumbers } from './exactJson'
import { cellToText, isBinaryType } from './formatCell'

/** Lo que enseña la tabla en vez de un binario: «(binario 5 B)». No es el dato, así que no se escribe como si lo fuera. */
const BINARY_LABEL = /^\((?:binario|binary) \d+ B\)$/

type Nested = unknown[] | Record<string, unknown>

/** Un texto en una columna JSON es el valor `"texto"`, salvo que sea JSON dejado tal cual por sus números enormes. */
function jsonText(v: unknown): string {
  if (typeof v === 'string' && hasRoundedNumbers(v)) {
    try {
      JSON.parse(v)
      return v
    } catch {
      // No es JSON: es un texto.
    }
  }
  return JSON.stringify(v)
}

/** Lista como la escribe PostgreSQL: `{1,NULL,"a b"}`. */
function pgArray(items: unknown[], elem: string): string {
  const json = /^jsonb?$/.test(elem)
  const quote = (s: string) => (s === '' || /^null$/i.test(s) || /[\s"\\{},]/.test(s) ? `"${s.replace(/[\\"]/g, '\\$&')}"` : s)
  const item = (v: unknown) => {
    if (v === null) return 'NULL'
    if (Array.isArray(v) && !json) return pgArray(v, elem)
    return quote(json ? jsonText(v) : cellToText(v))
  }
  return `{${items.map(item).join(',')}}`
}

/** Partes de `Tuple(a Int32, b Array(String))`, sin contar las comas de dentro de otros tipos. */
function typeArgs(type: string, name: string): string[] | null {
  if (!type.startsWith(`${name}(`)) return null
  const out: string[] = []
  let [depth, part, quoted] = [0, '', false]
  for (const c of type.slice(name.length + 1, -1)) {
    if (c === "'") quoted = !quoted
    if (!quoted) depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (c === ',' && !quoted && depth === 0) {
      out.push(part.trim())
      part = ''
    } else part += c
  }
  return [...out, part.trim()]
}

function clickhouse(v: unknown, dataType: string): string {
  // `Nullable(…)` y `LowCardinality(…)` no cambian cómo se escribe.
  const wrapped = /^(?:Nullable|LowCardinality)\((.*)\)$/.exec(dataType)
  if (wrapped) return clickhouse(v, wrapped[1])
  const literal = (x: unknown, t: string) => (x !== null && typeof x === 'object' ? clickhouse(x, t) : sqlLiteral(x, t, 'clickhouse'))
  const tuple = typeArgs(dataType, 'Tuple')
  if (Array.isArray(v)) {
    if (tuple) return `tuple(${v.map((x, i) => literal(x, tuple[i] ?? '')).join(', ')})`
    const elem = typeArgs(dataType, 'Array')
    if (elem) return `[${v.map((x) => literal(x, elem[0])).join(', ')}]`
  }
  const fields = v as Record<string, unknown>
  const map = typeArgs(dataType, 'Map')
  if (map) return `map(${Object.entries(fields).map(([k, x]) => `${quoteText(k, 'clickhouse')}, ${literal(x, map[1])}`).join(', ')})`
  if (tuple) {
    const named = tuple.map((t) => /^(?:`([^`]*)`|(\S+)) (.*)$/.exec(t))
    return `tuple(${named.map((m) => (m ? literal(fields[m[1] ?? m[2]] ?? null, m[3]) : 'NULL')).join(', ')})`
  }
  return quoteText(JSON.stringify(v), 'clickhouse')
}

function duckdb(v: unknown, dataType: string): string {
  if (Array.isArray(v)) return `[${v.map((x) => duckdb(x, dataType.replace(/\[\]$/, ''))).join(', ')}]`
  if (v === null || typeof v !== 'object') return sqlLiteral(v, dataType, 'duckdb')
  return `${dataType === 'map' ? 'MAP ' : ''}{${Object.entries(v).map(([k, x]) => `${quoteText(k)}: ${duckdb(x, '')}`).join(', ')}}`
}

function nested(v: Nested, dataType: string, engine?: DatabaseEngine): string {
  if (engine === 'clickhouse') return clickhouse(v, dataType)
  if (engine === 'duckdb') return duckdb(v, dataType)
  if ((engine === 'postgres' || engine === 'cockroachdb') && Array.isArray(v) && dataType.endsWith('[]')) return quoteText(pgArray(v, dataType.slice(0, -2)))
  return quoteText(cellToText(v), engine)
}

/** Un valor de la tabla como literal SQL del motor. Las mismas reglas que al exportar (`quote_*` en el backend). */
export function sqlLiteral(v: unknown, dataType: string, engine?: DatabaseEngine): string {
  if (v === null || v === undefined || typeof v === 'symbol') return 'NULL'
  if (typeof v === 'string' && BINARY_LABEL.test(v) && isBinaryType(dataType)) return `NULL /* ${v.slice(1, -1)} */`
  if (typeof v === 'number' || typeof v === 'bigint') return String(v)
  if (typeof v === 'boolean') return engine === 'mssql' ? String(Number(v)) : v ? 'TRUE' : 'FALSE'
  if (typeof v === 'object' && !(v instanceof Uint8Array)) return nested(v as Nested, dataType, engine)
  const json = engine && !['sqlite', 'libsql', 'duckdb', 'clickhouse'].includes(engine) && /^jsonb?$/i.test(dataType)
  return quoteText(json ? jsonText(v) : cellToText(v), engine)
}
