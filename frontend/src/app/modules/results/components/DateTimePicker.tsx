import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/app/utils/cn'
import {
  formatTemporal, hasDate, hasTime, isUtcZone, monthGrid, nowParts, parseTemporal, withMonth,
  type TemporalFormat, type TemporalKind, type TemporalParts,
} from '../utils/temporal'
import { txt } from '../i18n'
import { getLocale } from '@/app/i18n'

interface Props {
  kind: TemporalKind
  /** Texto actual de la celda. */
  text: string
  /** Formato con el que llegó el valor (o el del motor si era NULL): se escribe siempre igual. */
  format: TemporalFormat
  onChange: (text: string) => void
  /** Tras elegir un día: el foco vuelve al campo de texto. */
  onPicked: () => void
}

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const monthLabel = (year: number, month: number) =>
  new Intl.DateTimeFormat(getLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)))

/**
 * Calendario y hora para una celda de fecha. Edita el texto de la celda (que se puede seguir escribiendo a
 * mano) sin cambiar su formato: separador, segundos, decimales y zona quedan como venían.
 */
export default function DateTimePicker({ kind, text, format, onChange, onPicked }: Props) {
  const utc = isUtcZone(format.zone)
  const parsed = parseTemporal(text, kind)
  const parts: TemporalParts = parsed?.parts ?? { ...nowParts(utc), second: 0 }
  const [view, setView] = useState({ year: parts.year, month: parts.month })
  const today = nowParts(utc)
  const write = (p: TemporalParts) => onChange(formatTemporal(p, format, kind))

  const shift = (delta: number) =>
    setView((v) => {
      const m = v.month - 1 + delta
      return { year: v.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 + 1 }
    })

  const pickDay = (day: number) => {
    write({ ...withMonth(parts, view.year, view.month), day })
    onPicked()
  }

  const setTime = (field: 'hour' | 'minute' | 'second', raw: string, max: number) => {
    const n = Math.max(0, Math.min(max, Number.parseInt(raw || '0', 10) || 0))
    write({ ...parts, [field]: n })
  }

  const now = () => {
    const n = nowParts(utc)
    write(kind === 'date' ? { ...parts, year: n.year, month: n.month, day: n.day } : kind === 'time' ? { ...parts, hour: n.hour, minute: n.minute, second: n.second } : n)
    setView({ year: n.year, month: n.month })
    onPicked()
  }

  return (
    <div className="w-60 select-none p-2 text-[length:var(--fs-ui-sm)]">
      {hasDate(kind) && (
        <>
          <div className="mb-1.5 flex items-center justify-between">
            <button type="button" aria-label={txt.dateTimePicker.previousMonth} onClick={() => shift(-1)} className="cursor-pointer rounded p-1 text-muted hover:bg-hover hover:text-text">
              <ChevronLeft size={13} />
            </button>
            <span className="font-medium first-letter:uppercase">{monthLabel(view.year, view.month)}</span>
            <button type="button" aria-label={txt.dateTimePicker.nextMonth} onClick={() => shift(1)} className="cursor-pointer rounded p-1 text-muted hover:bg-hover hover:text-text">
              <ChevronRight size={13} />
            </button>
          </div>
          <div role="grid" aria-label={txt.dateTimePicker.calendar} className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-0.5 text-[10px] text-faint">{w}</span>
            ))}
            {monthGrid(view.year, view.month).flat().map((day, i) => {
              if (!day) return <span key={i} />
              const selected = parsed && parts.year === view.year && parts.month === view.month && parts.day === day
              const isToday = today.year === view.year && today.month === view.month && today.day === day
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={Boolean(selected)}
                  onClick={() => pickDay(day)}
                  className={cn(
                    'h-6 cursor-pointer rounded font-mono text-[11px] tabular-nums transition-colors',
                    selected ? 'bg-accent text-accent-fg' : 'text-text hover:bg-hover',
                    isToday && !selected && 'text-accent-text ring-1 ring-inset ring-accent/50',
                  )}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </>
      )}
      {hasTime(kind) && (
        <div className={cn('flex items-center gap-1', hasDate(kind) && 'mt-2 border-t border-border pt-2')}>
          <span className="mr-auto text-muted">{txt.dateTimePicker.time}</span>
          <TimeField label={txt.dateTimePicker.hours} value={parts.hour} max={23} onChange={(v) => setTime('hour', v, 23)} />
          <span className="text-faint">:</span>
          <TimeField label={txt.dateTimePicker.minutes} value={parts.minute} max={59} onChange={(v) => setTime('minute', v, 59)} />
          {(format.seconds || format.fractionDigits > 0) && (
            <>
              <span className="text-faint">:</span>
              <TimeField label={txt.dateTimePicker.seconds} value={parts.second} max={59} onChange={(v) => setTime('second', v, 59)} />
            </>
          )}
          {kind === 'date_time_tz' && format.zone && <span className="ml-1 font-mono text-[10px] text-faint">{utc ? 'UTC' : format.zone}</span>}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <button type="button" onClick={now} className="cursor-pointer rounded px-1.5 py-0.5 text-accent-text hover:bg-hover">
          {kind === 'date' ? txt.dateTimePicker.today : txt.dateTimePicker.now}
        </button>
        <span className="text-[10px] text-faint">{txt.dateTimePicker.enterAppliesEscCancels}</span>
      </div>
    </div>
  )
}

function TimeField({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: string) => void }) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      value={String(value).padStart(2, '0')}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(-2))}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          onChange(String((value + (e.key === 'ArrowUp' ? 1 : max)) % (max + 1)))
        }
      }}
      onFocus={(e) => e.target.select()}
      className="h-6 w-8 rounded border border-border bg-bg text-center font-mono text-[11px] tabular-nums text-text outline-none focus:border-accent"
    />
  )
}
