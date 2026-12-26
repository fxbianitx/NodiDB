import { describe, expect, it } from 'vitest'
import { latinFontCSS, pickStyle, pngScale, styleClasses } from './imageStyles'

describe('pngScale', () => {
  it('un diagrama normal sale al doble', () => {
    expect(pngScale(3000, 2000)).toBe(2)
  })
  it('un diagrama enorme se reduce para no pasar de 16.384 px de lado ni de 32 Mpx', () => {
    const s = pngScale(40_000, 12_000)
    expect(40_000 * s).toBeLessThanOrEqual(16_384)
    expect(40_000 * s * 12_000 * s).toBeLessThanOrEqual(32_000_000 + 1)
    expect(s).toBeLessThan(1)
  })
  it('el diagrama de 65 tablas de la revisión (5.966 × 3.154) baja de 2 para no pasar de 32 Mpx', () => {
    const s = pngScale(5966, 3154)
    expect(s).toBeGreaterThan(1)
    expect(s).toBeLessThan(2)
  })
})

describe('styleClasses', () => {
  it('los estilos repetidos comparten clase', () => {
    const { names, css } = styleClasses(['color:red;', 'color:blue;', 'color:red;'])
    expect(names).toEqual(['c0', 'c1', 'c0'])
    expect(css).toBe('.c0{color:red;}.c1{color:blue;}')
  })
})

describe('pickStyle', () => {
  it('solo copia las propiedades pedidas que tienen valor', () => {
    const style = { getPropertyValue: (p: string) => ({ color: 'rgb(1, 2, 3)', width: '10px' })[p] ?? '' }
    expect(pickStyle(style, ['color', 'height', 'width'])).toBe('color:rgb(1, 2, 3);width:10px;')
  })
})

describe('latinFontCSS', () => {
  it('se queda con las fuentes latinas y quita las repetidas', () => {
    const face = (range: string, weight = '400') => `@font-face{font-family: Inter;font-weight: ${weight};font-style: normal;unicode-range: ${range};}`
    const css = face('U+0-FF') + face('U+400-45F') + face('U+0-FF') + face('U+0-FF', '700')
    expect(latinFontCSS(css).match(/@font-face/g)).toHaveLength(2)
  })
})
