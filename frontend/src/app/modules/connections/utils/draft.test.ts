import { describe, expect, it } from 'vitest'
import { emptyDraft, rebaseDraft, sameValue } from './draft'

describe('formulario abierto mientras la conexión cambia por otro lado', () => {
  const start = { ...emptyDraft('postgres', 'Local'), id: 'c', name: 'Tienda', host: 'a' }

  it('coge lo nuevo y respeta lo que se está escribiendo', () => {
    const draft = { ...start, name: 'Tienda 2', secrets: { password: 'x' } }
    const out = rebaseDraft(draft, start, { ...start, name: 'Otro', folder: 'Trabajo', host: 'b' })
    expect(out).toMatchObject({ name: 'Tienda 2', folder: 'Trabajo', host: 'b', secrets: { password: 'x' } })
  })

  it('el orden de las claves no cuenta como cambio', () => {
    expect(sameValue({ a: 1, b: { c: [1, 2], d: null } }, { b: { d: null, c: [1, 2] }, a: 1 })).toBe(true)
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(true)
    expect(sameValue({ a: [1] }, { a: [1, 2] })).toBe(false)
  })
})
