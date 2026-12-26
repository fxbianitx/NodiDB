import { MAX_CELL_CHARS } from '../constants/grid.constants'
import type { FormattedCell } from '../types/results.types'
import { hasRoundedNumbers } from './exactJson'
import { txt } from '../i18n'

const NUMERIC = /int|numeric|decimal|float|double|real|serial|money|number/i
const DATE_TIME = /date|time/i
const JSON_TYPE = /json/i
const BINARY = /bytea|blob|binary/i

export const isBinaryType = (dataType: string) => BINARY.test(dataType) || /image/i.test(dataType)

export const isNumericType = (dataType: string) => NUMERIC.test(dataType)

/** Columna sin rellenar de una fila nueva: la base pondrá su valor (DEFAULT, autoincremento, IDENTITY…). */
export const NEW_DEFAULT = Symbol.for('nodidb.new-default')
/** Columna sin rellenar de una fila nueva que no tiene valor por defecto ni admite NULL. */
export const NEW_REQUIRED = Symbol.for('nodidb.new-required')

const truncate = (s: string, max = MAX_CELL_CHARS) => (s.length > max ? `${s.slice(0, max)}…` : s)

/** ISO legible: "2025-03-01T12:00:00.000Z" → "2025-03-01 12:00:00Z". Las fracciones que dicen algo se quedan. */
function readableDate(value: string): string {
  return value.replace('T', ' ').replace(/\.0+(?!\d)/, '')
}

function binarySize(value: unknown): number | null {
  if (value instanceof Uint8Array) return value.length
  if (typeof value === 'string' && value.startsWith('\\x')) return Math.floor((value.length - 2) / 2)
  return null
}

/** Texto crudo de una celda (para copiar/exportar); NULL → cadena vacía. */
export function cellToText(value: unknown): string {
  if (value === null || value === undefined || typeof value === 'symbol') return ''
  if (typeof value === 'object') return value instanceof Uint8Array ? `\\x${Array.from(value, (b) => b.toString(16).padStart(2, '0')).join('')}` : JSON.stringify(value)
  return String(value)
}

/** Texto que el backend recortó porque el resultado pesaba demasiado (`Cells::text`): termina en «…⁣[recortado: …]». */
export const isClipped = (value: unknown): boolean => typeof value === 'string' && /…\u2063\[[^\]]*\]$/.test(value.slice(-80))

/** Si el valor es JSON (objeto/array, o texto que lo contiene), devuelve el valor parseado. Con números que se redondearían, no. */
export function parseJsonValue(value: unknown): { parsed: unknown } | null {
  if (value !== null && typeof value === 'object' && !(value instanceof Uint8Array)) return { parsed: value }
  if (typeof value === 'string' && /^\s*[{[]/.test(value) && !hasRoundedNumbers(value)) {
    try {
      return { parsed: JSON.parse(value) }
    } catch {
      return null
    }
  }
  return null
}

export function formatCell(value: unknown, dataType: string): FormattedCell {
  if (value === NEW_DEFAULT) return { kind: 'pending', text: 'DEFAULT', align: 'left' }
  if (value === NEW_REQUIRED) return { kind: 'pending', text: txt.formatCell.required, align: 'left' }
  if (value === null || value === undefined) return { kind: 'null', text: 'NULL', align: 'left' }
  if (typeof value === 'boolean') return { kind: 'boolean', text: String(value), align: 'left', bool: value }
  if (typeof value === 'number' || typeof value === 'bigint') return { kind: 'number', text: String(value), align: 'right' }

  const size = BINARY.test(dataType) || value instanceof Uint8Array ? binarySize(value) : null
  if (size !== null) return { kind: 'binary', text: txt.formatCell.binaryB(size), align: 'left' }

  if (JSON_TYPE.test(dataType) || typeof value === 'object') {
    // Un objeto que llega como texto trae números demasiado grandes para JavaScript (o está recortado): tal cual.
    const raw = typeof value === 'string' && /^\s*[{[]/.test(value) ? value : (JSON.stringify(value) ?? '')
    return { kind: 'json', text: truncate(raw, 120), align: 'left' }
  }
  const text = String(value)
  if (DATE_TIME.test(dataType)) return { kind: 'date', text: readableDate(text), align: 'left' }
  if (isNumericType(dataType) && /^-?\d+(\.\d+)?$/.test(text)) return { kind: 'number', text, align: 'right' }
  return { kind: 'text', text: truncate(text.replace(/\s+/g, ' ')), align: 'left' }
}

/** Orden en cliente: números, booleanos y texto/fechas (ISO ordena bien como texto). */
export function compareValues(a: unknown, b: unknown, dataType: string): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  // Los enteros enormes que solo cambian en las últimas cifras empatan como número: decide el texto.
  if (isNumericType(dataType) && Number(a) !== Number(b) && !Number.isNaN(Number(a)) && !Number.isNaN(Number(b))) return Number(a) - Number(b)
  return cellToText(a).localeCompare(cellToText(b), undefined, { numeric: true })
}
