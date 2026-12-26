import type { CellInputKind } from '../types/results.types'

/** Fecha y hora por partes (calendario, sin zona: la zona va en el formato y no se convierte). */
export interface TemporalParts {
  year: number
  /** 1–12 */
  month: number
  day: number
  hour: number
  minute: number
  second: number
  /** Decimales de los segundos tal como venían («345» en «12.345»). */
  fraction: string
}

/** Cómo venía escrito el valor, para devolverlo igual. */
export interface TemporalFormat {
  /** Entre fecha y hora: «T» o espacio. */
  separator: 'T' | ' '
  seconds: boolean
  /** Cuántos decimales lleva (0 = ninguno). */
  fractionDigits: number
  /** Zona tal cual («Z», «+02:00», «+00»), o null. */
  zone: string | null
}

export type TemporalKind = Extract<CellInputKind, 'date' | 'time' | 'date_time' | 'date_time_tz'>

export const isTemporal = (k: CellInputKind | undefined): k is TemporalKind =>
  k === 'date' || k === 'time' || k === 'date_time' || k === 'date_time_tz'

export const hasDate = (k: TemporalKind) => k !== 'time'
export const hasTime = (k: TemporalKind) => k !== 'date'

const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:([T ])(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i
const TIME = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/

/** Formato por defecto si la celda está vacía (NULL): el que usa cada motor al mostrarlo. */
export function defaultFormat(kind: TemporalKind): TemporalFormat {
  return { separator: kind === 'date_time_tz' ? 'T' : ' ', seconds: true, fractionDigits: 0, zone: kind === 'date_time_tz' ? 'Z' : null }
}

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Lee un valor tal como lo muestra la tabla. null si no se entiende (fechas a. C., «infinity»…). */
export function parseTemporal(text: string, kind: TemporalKind): { parts: TemporalParts; format: TemporalFormat } | null {
  const t = text.trim()
  if (kind === 'time') {
    const m = TIME.exec(t)
    if (!m) return null
    const parts = { year: 2000, month: 1, day: 1, hour: +m[1], minute: +m[2], second: +(m[3] ?? 0), fraction: m[4] ?? '' }
    if (parts.hour > 23 || parts.minute > 59 || parts.second > 59) return null
    return { parts, format: { separator: ' ', seconds: m[3] !== undefined, fractionDigits: m[4]?.length ?? 0, zone: null } }
  }
  const m = DATE_TIME.exec(t)
  if (!m) return null
  const parts = {
    year: +m[1], month: +m[2], day: +m[3],
    hour: +(m[5] ?? 0), minute: +(m[6] ?? 0), second: +(m[7] ?? 0), fraction: m[8] ?? '',
  }
  if (parts.month < 1 || parts.month > 12 || parts.day < 1 || parts.day > daysIn(parts.year, parts.month)) return null
  if (parts.hour > 23 || parts.minute > 59 || parts.second > 59) return null
  const def = defaultFormat(kind)
  return {
    parts,
    format: {
      separator: (m[4] as 'T' | ' ' | undefined) ?? def.separator,
      seconds: m[5] === undefined ? def.seconds : m[7] !== undefined,
      fractionDigits: m[8]?.length ?? 0,
      zone: m[9] ?? (kind === 'date_time_tz' ? def.zone : null),
    },
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

/** Escribe las partes con el formato original. */
export function formatTemporal(p: TemporalParts, f: TemporalFormat, kind: TemporalKind): string {
  const date = `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`
  let time = `${pad(p.hour)}:${pad(p.minute)}`
  if (f.seconds || f.fractionDigits > 0) time += `:${pad(p.second)}`
  if (f.fractionDigits > 0) time += `.${p.fraction.padEnd(f.fractionDigits, '0').slice(0, f.fractionDigits)}`
  if (kind === 'date') return date
  if (kind === 'time') return time
  return `${date}${f.separator}${time}${kind === 'date_time_tz' && f.zone ? f.zone : ''}`
}

/** Ahora, por partes: en UTC si la columna tiene zona «Z»/«+00», si no en hora local. */
export function nowParts(utc: boolean): TemporalParts {
  const d = new Date()
  return utc
    ? { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), fraction: '' }
    : { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds(), fraction: '' }
}

/** ¿La zona es UTC? */
export const isUtcZone = (zone: string | null) => zone !== null && /^(z|[+-]00(:?00)?)$/i.test(zone)

/** Semanas del mes (lunes primero) para el calendario; 0 = hueco. */
export function monthGrid(year: number, month: number): number[][] {
  const first = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const total = daysIn(year, month)
  const cells = [...Array(first).fill(0), ...Array.from({ length: total }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(0)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

/** Ajusta el día si el mes nuevo tiene menos (31 → 30, 29 de febrero → 28). */
export function withMonth(p: TemporalParts, year: number, month: number): TemporalParts {
  return { ...p, year, month, day: Math.min(p.day, daysIn(year, month)) }
}
