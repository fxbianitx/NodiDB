const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')

/**
 * Convierte un color calculado por el navegador ("rgb(20, 20, 20)", "rgba(229, 56, 59, 0.14)")
 * al hexadecimal que pide Monaco ("#141414", "#e5383b24"). Devuelve null si no lo reconoce.
 */
export function cssColorToHex(color: string): string | null {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i.exec(color.trim())
  if (!m) return null
  const hex = `#${byte(Number(m[1]))}${byte(Number(m[2]))}${byte(Number(m[3]))}`
  if (m[4] === undefined) return hex
  const alpha = m[5] === '%' ? Number(m[4]) / 100 : Number(m[4])
  return alpha >= 1 ? hex : `${hex}${byte(alpha * 255)}`
}
