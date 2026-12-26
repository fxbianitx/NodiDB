import { describe, expect, it } from 'vitest'
import { VIEWER_MAX_CHARS, viewerText } from './viewerText'

describe('viewerText', () => {
  it('un texto normal se muestra entero', () => {
    expect(viewerText('hola')).toEqual({ text: 'hola', length: 4, truncated: false, json: null })
  })
  it('un texto de 5 millones de caracteres se recorta, pero cuenta su longitud real', () => {
    const v = viewerText('x'.repeat(5_000_000))
    expect(v.text).toHaveLength(VIEWER_MAX_CHARS)
    expect(v.length).toBe(5_000_000)
    expect(v.truncated).toBe(true)
  })
  it('un JSON pequeño sale formateado y con árbol', () => {
    const v = viewerText('{"nivel":1}')
    expect(v.text).toBe('{\n  "nivel": 1\n}')
    expect(v.json).toEqual({ parsed: { nivel: 1 } })
  })
  it('un JSON enorme no arma el árbol y se recorta como texto', () => {
    const big = JSON.stringify({ a: 'y'.repeat(VIEWER_MAX_CHARS) })
    const v = viewerText(big)
    expect(v.json).toBeNull()
    expect(v.truncated).toBe(true)
  })
  it('NULL', () => {
    expect(viewerText(null).text).toBe('NULL')
  })
})
