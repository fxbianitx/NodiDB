import { intlLocale, perLocale } from '@/app/i18n'
import { formatClock } from '@/app/utils/format'
import type { DayGroup, QueryHistoryEntry } from '../types/history.types'
import { txt } from '../i18n'

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const longDate = perLocale((locale) => new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : intlLocale(), { day: 'numeric', month: 'long', year: 'numeric' }))

/** Agrupa (ya ordenadas, recientes primero) en "Hoy", "Ayer" y fechas anteriores. */
export function groupByDay(entries: QueryHistoryEntry[], now = new Date()): DayGroup[] {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const groups: DayGroup[] = []
  for (const e of entries) {
    const d = new Date(e.executedAt)
    const key = dayKey(d)
    const label = key === dayKey(now) ? txt.groupByDay.today : key === dayKey(yesterday) ? txt.groupByDay.yesterday : longDate().format(d)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.entries.push(e)
    else groups.push({ key, label, entries: [e] })
  }
  return groups
}

export const formatTime = (iso: string): string =>
  formatClock(new Date(iso))
