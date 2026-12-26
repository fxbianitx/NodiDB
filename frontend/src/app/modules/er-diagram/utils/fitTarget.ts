import type { XY } from '../types/er.types'

interface Box {
  id: string
  position: XY
  width?: number
  height?: number
}

/**
 * Qué tablas encuadrar. Si todo el diagrama cabe con el zoom mínimo, null (se encuadra entero).
 * Si no cabe (cientos de tablas), las de la zona con más tablas que cabe en pantalla con ese zoom:
 * centrar el diagrama entero dejaría un hueco vacío (o casi) en medio de la vista.
 */
export function fitTarget(nodes: Box[], view: { width: number; height: number }, minZoom: number): string[] | null {
  if (nodes.length === 0) return null
  const centers = nodes.map((n) => ({ id: n.id, x: n.position.x + (n.width ?? 0) / 2, y: n.position.y + (n.height ?? 0) / 2 }))
  const xs = nodes.flatMap((n) => [n.position.x, n.position.x + (n.width ?? 0)])
  const ys = nodes.flatMap((n) => [n.position.y, n.position.y + (n.height ?? 0)])
  // Ventana visible con el zoom mínimo, con margen para el relleno del encuadre.
  const w = (view.width / minZoom) * 0.8
  const h = (view.height / minZoom) * 0.8
  if (Math.max(...xs) - Math.min(...xs) <= w && Math.max(...ys) - Math.min(...ys) <= h) return null
  let best: string[] = []
  for (const c of centers) {
    const inside = centers.filter((o) => Math.abs(o.x - c.x) <= w / 2 && Math.abs(o.y - c.y) <= h / 2)
    if (inside.length > best.length) best = inside.map((o) => o.id)
  }
  return best
}
