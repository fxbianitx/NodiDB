/** Marcas que quedan sueltas al separar una letra de su acento. */
const MARKS = /[\u0300-\u036f]/g
const ASCII = /^[\x20-\x7e]*$/

const foldChar = (c: string): string => {
  const plain = c.normalize('NFD').replace(MARKS, '').toLowerCase()
  return plain.length === 1 ? plain : c
}

/**
 * Texto para buscar sin distinguir mayúsculas ni acentos: «Año» → «ano». Conserva la longitud del texto en NFC,
 * así una posición en el resultado vale también en `text.normalize('NFC')`.
 */
export function foldText(text: string): string {
  if (ASCII.test(text)) return text.toLowerCase()
  return text.normalize('NFC').split('').map(foldChar).join('')
}

/** ¿Contiene `text` lo buscado? Vacío: sí. */
export const matchesText = (text: string, query: string): boolean => foldText(text).includes(foldText(query.trim()))

/** Divide el texto en [antes, coincidencia, después] para resaltar lo buscado. */
export function splitMatch(text: string, query: string): [string, string, string] {
  const q = foldText(query.trim())
  const source = text.normalize('NFC')
  const i = q ? foldText(source).indexOf(q) : -1
  if (i < 0) return [text, '', '']
  return [source.slice(0, i), source.slice(i, i + q.length), source.slice(i + q.length)]
}
