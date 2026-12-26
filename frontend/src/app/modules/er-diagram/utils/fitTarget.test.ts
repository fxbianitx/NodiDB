import { describe, expect, it } from 'vitest'
import { fitTarget } from './fitTarget'

const box = (id: string, x: number, y: number) => ({ id, position: { x, y }, width: 200, height: 100 })
const view = { width: 1000, height: 800 }

describe('fitTarget', () => {
  it('encuadra todo si cabe con el zoom mínimo', () => {
    expect(fitTarget([box('a', 0, 0), box('b', 5000, 4000)], view, 0.1)).toBeNull()
  })

  it('si no cabe, elige la zona con más tablas', () => {
    const cluster = [box('c1', 50_000, 50_000), box('c2', 50_400, 50_000), box('c3', 50_000, 50_300)]
    expect(fitTarget([box('solo', 0, 0), ...cluster], view, 0.1)).toEqual(['c1', 'c2', 'c3'])
  })

  it('sin tablas no hay nada que encuadrar', () => {
    expect(fitTarget([], view, 0.1)).toBeNull()
  })
})
