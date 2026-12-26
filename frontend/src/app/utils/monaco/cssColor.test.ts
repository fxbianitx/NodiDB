import { describe, expect, it } from 'vitest'
import { cssColorToHex } from './cssColor'

describe('cssColorToHex', () => {
  it('convierte rgb a hexadecimal', () => {
    expect(cssColorToHex('rgb(20, 20, 20)')).toBe('#141414')
    expect(cssColorToHex('rgb(229 56 59)')).toBe('#e5383b')
  })

  it('añade la transparencia como dos dígitos más (como hacía la paleta fija de Monaco)', () => {
    expect(cssColorToHex('rgba(229, 56, 59, 0.14)')).toBe('#e5383b24')
    expect(cssColorToHex('rgba(214, 40, 40, 0.1)')).toBe('#d628281a')
    expect(cssColorToHex('rgb(0 0 0 / 50%)')).toBe('#00000080')
  })

  it('ignora la transparencia completa', () => {
    expect(cssColorToHex('rgba(1, 2, 3, 1)')).toBe('#010203')
  })

  it('devuelve null con formatos que no reconoce', () => {
    expect(cssColorToHex('color-mix(in srgb, red, blue)')).toBeNull()
    expect(cssColorToHex('')).toBeNull()
  })
})
