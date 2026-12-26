import { common, getLocale, intlLocale, perLocale } from '@/app/i18n'

/** Coma o punto decimal según el idioma y la región del sistema: España y Argentina, «1,5»; México y Perú, «1.5». */
const decimalMark = perLocale(() => new Intl.NumberFormat(intlLocale()).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.')

/** es-ES escribe «1000» pero «10.000»; 'de-DE' agrupa igual y también los números de 4 cifras. */
const numberLocale = (): string => (getLocale() === 'es' && decimalMark() === ',' ? 'de-DE' : intlLocale())

const integer = perLocale(() => new Intl.NumberFormat(numberLocale()))
const dateTime = perLocale(() => new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' }))

export const formatNumber = (n: number): string => integer().format(n)

export const formatDate = (d: Date | string): string => dateTime().format(new Date(d))

export const formatDuration = (ms: number): string =>
  ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`

/** Hora del reloj sin segundos: 21:48 o, según el idioma, 9:48 PM. */
export const formatClock = (d: Date): string =>
  d.toLocaleTimeString(getLocale() === 'es' ? 'es-ES' : intlLocale(), { hour: '2-digit', minute: '2-digit' })

/** "hace 2 h", "hace 3 d"… */
export function formatRelativeTime(date: Date | string, now: number = Date.now()): string {
  const min = Math.floor((now - new Date(date).getTime()) / 60_000)
  if (min < 1) return common.format.justNow
  if (min < 60) return common.format.minutesAgo(min)
  const h = Math.floor(min / 60)
  if (h < 24) return common.format.hoursAgo(h)
  const d = Math.floor(h / 24)
  if (d < 30) return common.format.daysAgo(d)
  return common.format.monthsAgo(Math.floor(d / 30))
}

/** Decimal con la coma o el punto que toca: 1.5 → "1,5" en España. */
export const withDecimalMark = (fixed: string): string => fixed.replace('.', decimalMark())

/** 1.234 → "1,2k"; 4.800.000 → "4,8M". */
export function formatCompact(n: number): string {
  const fmt = (v: number, suffix: string) => `${withDecimalMark(v.toFixed(1).replace(/\.0$/, ''))}${suffix}`
  if (n < 1000) return String(n)
  if (n < 1_000_000) return fmt(n / 1000, 'k')
  if (n < 1_000_000_000) return fmt(n / 1_000_000, 'M')
  return fmt(n / 1_000_000_000, 'B')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

const decimal = perLocale(() => new Intl.NumberFormat(numberLocale(), { maximumFractionDigits: 2 }))

/** Número con separadores de miles y hasta 2 decimales (1.234,5). */
export const formatDecimal = (n: number | bigint): string => decimal().format(n)
