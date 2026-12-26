import { describe, expect, it } from 'vitest'
import { MINIMAP_HEIGHT, miniMapMinSize } from './MiniMapTable'

const box = (x: number, y: number) => ({ position: { x, y }, width: 248, height: 120 })

describe('miniMapMinSize', () => {
  it('sin tablas, sin mínimo', () => {
    expect(miniMapMinSize([])).toBe(0)
  })

  it('en un diagrama enorme cada tabla ocupa al menos 3 px del minimapa', () => {
    const nodes = [box(0, 0), box(20_000, 47_000)]
    const scale = (47_000 + 120) / MINIMAP_HEIGHT
    const min = miniMapMinSize(nodes)
    expect(min / scale).toBeGreaterThanOrEqual(3)
    expect(min % 50).toBe(0)
  })

  it('en un diagrama pequeño el mínimo no supera el tamaño real de la tabla', () => {
    expect(miniMapMinSize([box(0, 0), box(800, 400)])).toBeLessThanOrEqual(50)
  })
})
