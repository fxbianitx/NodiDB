import type { XY } from '../types/er.types'

const orient = (p: XY, q: XY, r: XY) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)

/** Cruce estricto entre dos segmentos (tocarse en un extremo o ir superpuestos no cuenta). */
function segmentsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const d1 = orient(c, d, a)
  const d2 = orient(c, d, b)
  const d3 = orient(a, b, c)
  const d4 = orient(a, b, d)
  const opposite = (u: number, v: number) => (u > 0.5 && v < -0.5) || (u < -0.5 && v > 0.5)
  return opposite(d1, d2) && opposite(d3, d4)
}

function routesCross(a: XY[], b: XY[]): boolean {
  for (let i = 0; i < a.length - 1; i++)
    for (let j = 0; j < b.length - 1; j++) if (segmentsCross(a[i], a[i + 1], b[j], b[j + 1])) return true
  return false
}

/** Número de pares de relaciones cuyas rutas se cruzan. */
export function countCrossings(routes: XY[][]): number {
  let n = 0
  for (let i = 0; i < routes.length; i++)
    for (let j = i + 1; j < routes.length; j++) if (routesCross(routes[i], routes[j])) n++
  return n
}
