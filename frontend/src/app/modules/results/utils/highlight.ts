/** Divide el texto en [antes, coincidencia, después] (sin distinguir mayúsculas). */
export function splitMatch(text: string, query: string): [string, string, string] {
  const q = query.trim()
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (i < 0) return [text, '', '']
  return [text.slice(0, i), text.slice(i, i + q.length), text.slice(i + q.length)]
}
