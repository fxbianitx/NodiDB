import type { StatementRange } from '../types/query.types'

/**
 * Reemplaza comentarios y cadenas por espacios (misma longitud; conserva saltos de línea). `keepNames`: lo que va entre
 * comillas dobles se deja, porque puede ser el nombre de una tabla.
 */
export function maskSql(sql: string, keepNames = false): string {
  const out = sql.split('')
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '
  }
  let i = 0
  while (i < sql.length) {
    const c = sql[i]
    const next = sql[i + 1]
    if (c === '-' && next === '-') {
      const end = sql.indexOf('\n', i)
      const stop = end < 0 ? sql.length : end
      blank(i, stop)
      i = stop
    } else if (c === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2)
      const stop = end < 0 ? sql.length : end + 2
      blank(i, stop)
      i = stop
    } else if (c === "'" || c === '"') {
      let j = i + 1
      while (j < sql.length) {
        if (sql[j] === c && sql[j + 1] === c) j += 2
        else if (sql[j] === c) break
        else j++
      }
      if (c === "'" || !keepNames) blank(i, Math.min(j + 1, sql.length))
      i = j + 1
    } else if (c === '$') {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0]
      const end = tag ? sql.indexOf(tag, i + tag.length) : -1
      if (tag && end >= 0) {
        blank(i, end + tag.length)
        i = end + tag.length
      } else i++
    } else i++
  }
  return out.join('')
}

/** Separa por ";" ignorando los de cadenas y comentarios; omite las sentencias vacías. */
export function splitStatements(sql: string): StatementRange[] {
  const masked = maskSql(sql)
  const result: StatementRange[] = []
  let from = 0
  const push = (to: number) => {
    const maskedSeg = masked.slice(from, to)
    if (maskedSeg.trim()) {
      const lead = sql.slice(from, to).search(/\S/)
      const text = sql.slice(from, to).trim()
      result.push({ text, start: from + lead, end: from + lead + text.length })
    }
  }
  for (let i = 0; i < masked.length; i++) {
    if (masked[i] === ';') {
      push(i)
      from = i + 1
    }
  }
  push(masked.length)
  return result
}

export function lineColumnToOffset(sql: string, line: number, column: number): number {
  const lines = sql.split('\n')
  let offset = 0
  for (let i = 0; i < Math.min(line - 1, lines.length); i++) offset += lines[i].length + 1
  return offset + Math.max(0, column - 1)
}

/** Sentencia bajo el cursor: la última que empieza antes (o en) el cursor. */
export function statementAtOffset(sql: string, offset: number): StatementRange | null {
  const all = splitStatements(sql)
  if (all.length === 0) return null
  const before = all.filter((s) => s.start <= offset)
  return before.length ? before[before.length - 1] : all[0]
}
