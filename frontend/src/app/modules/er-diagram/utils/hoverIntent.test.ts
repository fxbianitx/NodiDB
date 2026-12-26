import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHoverIntent, NO_HOVER, type Hover } from './hoverIntent'

const table = (id: string): Hover => ({ table: id, edge: null })

describe('createHoverIntent', () => {
  let applied: Hover[]
  beforeEach(() => {
    vi.useFakeTimers()
    applied = []
  })
  afterEach(() => vi.useRealTimers())
  const intent = () => createHoverIntent((h) => applied.push(h), { enterMs: 150, leaveMs: 120 })

  it('cruzar tablas sin detenerse no resalta nada', () => {
    const h = intent()
    for (const id of ['a', 'b', 'c', 'd']) {
      h.enter(table(id))
      vi.advanceTimersByTime(40)
      h.leave()
      vi.advanceTimersByTime(40)
    }
    expect(applied).toEqual([])
  })

  it('al detenerse sobre una tabla se resalta', () => {
    const h = intent()
    h.enter(table('a'))
    vi.advanceTimersByTime(150)
    expect(applied).toEqual([table('a')])
  })

  it('de una tabla a otra pasa directo, sin volver al estado normal', () => {
    const h = intent()
    h.enter(table('a'))
    vi.advanceTimersByTime(200)
    h.leave()
    vi.advanceTimersByTime(60)
    h.enter(table('b'))
    vi.advanceTimersByTime(200)
    expect(applied).toEqual([table('a'), table('b')])
  })

  it('al salir del todo se quita el resaltado', () => {
    const h = intent()
    h.enter(table('a'))
    vi.advanceTimersByTime(200)
    h.leave()
    vi.advanceTimersByTime(120)
    expect(applied).toEqual([table('a'), NO_HOVER])
  })

  it('dispose descarta lo pendiente', () => {
    const h = intent()
    h.enter(table('a'))
    h.dispose()
    vi.advanceTimersByTime(500)
    expect(applied).toEqual([])
  })
})
