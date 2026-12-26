import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mem = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: vi.fn((k: string, v: string) => void mem.set(k, v)),
  removeItem: (k: string) => void mem.delete(k),
})

const { deferredStorage, flushDeferredStorage } = await import('./deferredStorage')

describe('deferredStorage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mem.clear()
    vi.mocked(localStorage.setItem).mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('agrupa los cambios seguidos en una sola escritura', () => {
    for (let i = 0; i < 50; i++) deferredStorage.setItem('k', String(i))
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(deferredStorage.getItem('k')).toBe('49')
    vi.advanceTimersByTime(500)
    expect(localStorage.setItem).toHaveBeenCalledTimes(1)
    expect(mem.get('k')).toBe('49')
  })

  it('escribiendo sin pausas también se guarda, como mucho un segundo después', () => {
    for (let i = 0; i < 30; i++) {
      deferredStorage.setItem('k', String(i))
      vi.advanceTimersByTime(100)
    }
    expect(Number(mem.get('k'))).toBeGreaterThanOrEqual(19)
    expect(vi.mocked(localStorage.setItem).mock.calls.length).toBeLessThanOrEqual(3)
  })

  it('los borrados pendientes se ven al leer y se escriben al vaciar', () => {
    mem.set('k', 'viejo')
    deferredStorage.removeItem('k')
    expect(deferredStorage.getItem('k')).toBeNull()
    flushDeferredStorage()
    expect(mem.has('k')).toBe(false)
  })
})
