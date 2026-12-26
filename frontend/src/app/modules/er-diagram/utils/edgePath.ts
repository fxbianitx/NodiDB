import type { XY } from '../types/er.types'

const near = (a: number, b: number) => Math.abs(a - b) < 1

/**
 * Ajusta la ruta del layout a la posición real de los puntos de conexión en pantalla
 * (pueden diferir 1-2 px) sin perder los ángulos rectos.
 */
export function snapRoute(route: XY[], source: XY, target: XY): XY[] {
  if (route.length < 2) return [source, target]
  const pts = route.map((p) => ({ ...p }))
  const last = pts.length - 1
  if (pts.length > 2) {
    if (near(pts[0].y, pts[1].y)) pts[1].y = source.y
    else pts[1].x = source.x
    if (near(pts[last].y, pts[last - 1].y)) pts[last - 1].y = target.y
    else pts[last - 1].x = target.x
  }
  pts[0] = source
  pts[last] = target
  return pts
}

/** Polilínea ortogonal con esquinas redondeadas. */
export function roundedPath(points: XY[], radius = 6): string {
  if (points.length < 2) return ''
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const [prev, cur, next] = [points[i - 1], points[i], points[i + 1]]
    const r = Math.min(radius, dist(prev, cur) / 2, dist(cur, next) / 2)
    const a = toward(cur, prev, r)
    const b = toward(cur, next, r)
    d += ` L ${a.x} ${a.y} Q ${cur.x} ${cur.y} ${b.x} ${b.y}`
  }
  const end = points[points.length - 1]
  return `${d} L ${end.x} ${end.y}`
}

const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)

function toward(from: XY, to: XY, r: number): XY {
  const d = dist(from, to) || 1
  return { x: from.x + ((to.x - from.x) / d) * r, y: from.y + ((to.y - from.y) / d) * r }
}

/** Punto medio a lo largo de la ruta (para la etiqueta de la relación). */
export function midpoint(points: XY[]): XY {
  const total = points.slice(1).reduce((s, p, i) => s + dist(points[i], p), 0)
  let walked = 0
  for (let i = 1; i < points.length; i++) {
    const seg = dist(points[i - 1], points[i])
    if (walked + seg >= total / 2) {
      const t = seg ? (total / 2 - walked) / seg : 0
      return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t }
    }
    walked += seg
  }
  return points[0]
}

/** Separación del lazo de una autorrelación respecto al borde de la tabla. */
const SELF_LOOP_OFFSET = 36

/**
 * Autorrelación (p. ej. parent_id → id): un lazo corto por el lado derecho que une las dos filas,
 * en lugar de rodear la tabla.
 */
export function selfLoopRoute(source: XY, targetY: number): XY[] {
  const x = source.x + SELF_LOOP_OFFSET
  return [source, { x, y: source.y }, { x, y: targetY }, { x: source.x, y: targetY }]
}
