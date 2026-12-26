import type { MiniMapNodeProps } from '@xyflow/react'
import { memo, type ComponentType } from 'react'

/** Medidas del minimapa en pantalla (px). */
export const MINIMAP_WIDTH = 168
export const MINIMAP_HEIGHT = 108
/** Tamaño mínimo de una tabla en el minimapa (px de pantalla). */
const MIN_SCREEN_PX = 3

interface Box {
  position: { x: number; y: number }
  width?: number
  height?: number
}

/**
 * Tamaño mínimo de una tabla en el minimapa, en unidades del lienzo. Con cientos de tablas el diagrama
 * mide decenas de miles de px y cada tabla quedaba en medio píxel: el minimapa parecía vacío.
 * Se redondea para no regenerar el componente (y repintar el minimapa) en cada arrastre.
 */
export function miniMapMinSize(nodes: Box[]): number {
  if (nodes.length === 0) return 0
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const n of nodes) {
    minX = Math.min(minX, n.position.x)
    minY = Math.min(minY, n.position.y)
    maxX = Math.max(maxX, n.position.x + (n.width ?? 0))
    maxY = Math.max(maxY, n.position.y + (n.height ?? 0))
  }
  const scale = Math.max((maxX - minX) / MINIMAP_WIDTH, (maxY - minY) / MINIMAP_HEIGHT)
  return Math.ceil((scale * MIN_SCREEN_PX) / 50) * 50
}

/** Tabla del minimapa: un rectángulo de al menos `min` unidades por lado, centrado en la tabla. */
export function miniMapTable(min: number): ComponentType<MiniMapNodeProps> {
  function MiniMapTable({ x, y, width, height, color }: MiniMapNodeProps) {
    const w = Math.max(width, min)
    const h = Math.max(height, min)
    return <rect x={x + (width - w) / 2} y={y + (height - h) / 2} width={w} height={h} rx={Math.min(w, h) / 8} style={{ fill: color }} />
  }
  return memo(MiniMapTable)
}
