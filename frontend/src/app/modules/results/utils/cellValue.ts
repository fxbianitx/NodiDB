import type { CellDraft, CellInput } from '../types/results.types'
import { isTemporal, parseTemporal, type TemporalKind } from './temporal'
import { txt } from '../i18n'

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i
/** Fechas que el calendario no entiende: las especiales de PostgreSQL y la fecha en cero de MySQL (si vale, lo dice el servidor). */
const SPECIAL_DATE = /^(-?infinity|epoch|now|today|tomorrow|yesterday|0000-00-00([ T]00:00:00(\.0+)?)?)$|\sbc$/i

const FORMATS: Record<TemporalKind, string> = { date: 'YYYY-MM-DD', time: 'HH:MM:SS', date_time: 'YYYY-MM-DD HH:MM:SS', date_time_tz: 'YYYY-MM-DDTHH:MM:SSZ' }

/** Cómo se escribe una fecha u hora: «AAAA-MM-DD». */
export const temporalHint = (kind: TemporalKind): string => FORMATS[kind].replace('YYYY', txt.cellValue.yearLetters)

export type Checked = { ok: true; draft: CellDraft } | { ok: false; error: string }

/**
 * Valida lo escrito según la columna y lo deja listo para guardar.
 * - Vacío en una columna que no es de texto → NULL (si la admite). En texto, '' sigue siendo texto vacío.
 * - Números, JSON y fechas se comprueban antes de mandarlos a la base.
 */
export function checkDraft(draft: CellDraft, input?: CellInput): Checked {
  const nullable = input?.nullable ?? true
  const kind = input?.kind ?? 'text'
  const empty = !draft.isNull && draft.text.trim() === '' && kind !== 'text'
  if (draft.isNull || empty) {
    return nullable ? { ok: true, draft: { text: '', isNull: true } } : { ok: false, error: empty ? txt.cellValue.thisColumnDoesntAllowEmpty : txt.cellValue.thisColumnDoesntAllowNull }
  }
  const text = draft.text
  switch (kind) {
    case 'number':
      return NUMBER.test(text.trim()) ? { ok: true, draft: { text: text.trim(), isNull: false } } : { ok: false, error: txt.cellValue.notAValidNumber }
    case 'json':
      try {
        JSON.parse(text)
        return { ok: true, draft }
      } catch (e) {
        return { ok: false, error: txt.cellValue.invalidJson(e instanceof Error ? e.message : String(e)) }
      }
    case 'enum':
    case 'boolean':
      return !input?.options?.length || input.options.includes(text) ? { ok: true, draft } : { ok: false, error: txt.cellValue.valueNotAllowedOptions(input.options.join(', ')) }
    default:
      if (isTemporal(kind) && !SPECIAL_DATE.test(text.trim()) && !parseTemporal(text, kind)) {
        return { ok: false, error: txt.cellValue.invalidDateOrTimeFormat(temporalHint(kind)) }
      }
      return { ok: true, draft }
  }
}

/** Qué significa una opción booleana («1», «t»… → true), o null si no se reconoce. */
export function booleanOf(option: string): boolean | null {
  if (/^(1|true|t)$/i.test(option)) return true
  if (/^(0|false|f)$/i.test(option)) return false
  return null
}

/** Texto de una opción booleana para que se entienda («1» → verdadero). */
export function optionHint(option: string, kind: CellInput['kind']): string | null {
  const value = kind === 'boolean' ? booleanOf(option) : null
  return value === null ? null : value ? txt.cellValue.isTrue : txt.cellValue.isFalse
}

/** Valor «verdadero» y «falso» de un booleano (p. ej. `true`/`false` o `1`/`0`), o null si no se reconocen. */
export function booleanValues(options: string[] | undefined): { on: string; off: string } | null {
  if (options?.length !== 2) return null
  const on = options.find((o) => booleanOf(o) === true)
  const off = options.find((o) => booleanOf(o) === false)
  return on && off ? { on, off } : null
}
