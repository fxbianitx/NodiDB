import { describe, expect, it } from 'vitest'
import { hasNextPage, totalFromPage } from './rowTotal'

describe('totalFromPage', () => {
  it('una página incompleta da el total sin contar', () => {
    expect(totalFromPage(0, 40, 100)).toEqual({ rows: 40, kind: 'exact' })
    expect(totalFromPage(200, 1, 100)).toEqual({ rows: 201, kind: 'exact' })
    expect(totalFromPage(0, 0, 100)).toEqual({ rows: 0, kind: 'exact' })
  })

  it('una llena, o vacía más allá del final, no dice cuántas hay', () => {
    expect(totalFromPage(0, 100, 100)).toBeNull()
    expect(totalFromPage(300, 0, 100)).toBeNull()
  })
})

describe('hasNextPage', () => {
  it('con el total exacto, solo si quedan filas', () => {
    expect(hasNextPage({ rows: 200, kind: 'exact' }, 200, 100, 100)).toBe(false)
    expect(hasNextPage({ rows: 201, kind: 'exact' }, 200, 100, 100)).toBe(true)
  })

  it('sin total exacto, si la página está llena', () => {
    expect(hasNextPage(null, 100, 100, 100)).toBe(true)
    // La estimación del servidor puede quedarse corta.
    expect(hasNextPage({ rows: 50, kind: 'estimate' }, 100, 100, 100)).toBe(true)
    expect(hasNextPage({ rows: 0, kind: 'moreThan' }, 140, 40, 100)).toBe(false)
  })
})
