/**
 * JSON con números que JavaScript redondearía (más de 15 cifras: `9007199254740993`). `JSON.parse` los cambia sin
 * avisar, así que se leen aparte y se devuelven tal como venían.
 */
const TOKENS = /"(?:\\.|[^"\\])*"|-?\d[\d.eE+-]*/g
const MARK = '\uE000'

/** Signo, cifras significativas y posición de la coma: igual para dos escrituras del mismo número. */
function digits(n: string): string {
  const [mantissa, exp = '0'] = n.toLowerCase().split('e')
  const [int, frac = ''] = mantissa.replace(/^[-+]/, '').split('.')
  const all = int + frac
  const significant = all.replace(/^0+/, '')
  if (!significant) return '0'
  return `${mantissa.startsWith('-') ? '-' : ''}${significant.replace(/0+$/, '')}e${Number(exp) + int.length - (all.length - significant.length)}`
}

const rounds = (token: string) => token.length > 15 && digits(String(Number(token))) !== digits(token)

export const hasRoundedNumbers = (raw: string): boolean => (raw.match(TOKENS) ?? []).some((t) => t[0] !== '"' && rounds(t))

/** Formatea (o compacta) sin tocar ningún número. Lanza el error de `JSON.parse` si no es JSON. */
export function reformatJson(raw: string, indent?: number): string {
  JSON.parse(raw)
  const safe = raw.replace(TOKENS, (t) => (t[0] !== '"' && rounds(t) ? `"${MARK}${t}${MARK}"` : t))
  return JSON.stringify(JSON.parse(safe), null, indent).replace(new RegExp(`"${MARK}([^"${MARK}]+)${MARK}"`, 'g'), '$1')
}
