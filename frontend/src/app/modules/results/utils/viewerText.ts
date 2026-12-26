import { hasRoundedNumbers, reformatJson } from './exactJson'
import { cellToText, parseJsonValue } from './formatCell'

/**
 * Caracteres que muestra el visor de celda. Pintar entero un texto de millones de caracteres (con salto de línea
 * en cualquier punto) congelaba la ventana ~28 s; «Copiar valor» sigue copiando el valor completo.
 */
export const VIEWER_MAX_CHARS = 50_000

export interface ViewerText {
  /** Lo que se pinta en la pestaña Texto. */
  text: string
  /** Longitud del valor completo. */
  length: number
  truncated: boolean
  /** Valor JSON para el árbol; solo si cabe entero en el visor (un árbol de millones de nodos también congela). */
  json: { parsed: unknown } | null
}

/** JSON con números muy grandes: formateado sin tocarlos (el árbol los redondearía). */
function pretty(raw: string): string {
  try {
    return reformatJson(raw, 2)
  } catch {
    return raw
  }
}

export function viewerText(value: unknown): ViewerText {
  if (value === null || value === undefined) return { text: 'NULL', length: 0, truncated: false, json: null }
  const raw = cellToText(value)
  const json = raw.length <= VIEWER_MAX_CHARS ? parseJsonValue(value) : null
  const full = json ? JSON.stringify(json.parsed, null, 2) : raw.length <= VIEWER_MAX_CHARS && hasRoundedNumbers(raw) ? pretty(raw) : raw
  const truncated = full.length > VIEWER_MAX_CHARS
  return { text: truncated ? full.slice(0, VIEWER_MAX_CHARS) : full, length: raw.length, truncated, json }
}
