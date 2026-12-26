import { describe, expect, it } from 'vitest'
import { parsePreference, parseSystemThemes, resolveTheme } from './themePreference'

describe('parsePreference', () => {
  it('migra los valores antiguos oscuro/claro a los temas NodiDB', () => {
    expect(parsePreference('dark')).toBe('nodidb-dark')
    expect(parsePreference('light')).toBe('nodidb-light')
  })

  it('acepta un tema del catálogo o «system»', () => {
    expect(parsePreference('dracula')).toBe('dracula')
    expect(parsePreference('system')).toBe('system')
  })

  it('sin valor o con un tema que ya no existe, sigue al sistema', () => {
    expect(parsePreference(null)).toBe('system')
    expect(parsePreference('tema-borrado')).toBe('system')
  })
})

describe('parseSystemThemes', () => {
  it('lee los temas preferidos guardados', () => {
    expect(parseSystemThemes('{"dark":"nord","light":"github-light"}')).toEqual({ dark: 'nord', light: 'github-light' })
  })

  it('descarta temas inexistentes, del tipo equivocado o JSON roto', () => {
    expect(parseSystemThemes('{"dark":"github-light","light":"nada"}')).toEqual({ dark: 'nodidb-dark', light: 'nodidb-light' })
    expect(parseSystemThemes('{roto')).toEqual({ dark: 'nodidb-dark', light: 'nodidb-light' })
    expect(parseSystemThemes(null)).toEqual({ dark: 'nodidb-dark', light: 'nodidb-light' })
  })
})

describe('resolveTheme', () => {
  const system = { dark: 'dracula', light: 'solarized-light' } as const
  it('con un tema fijo, ignora el sistema operativo', () => {
    expect(resolveTheme('nord', system, false)).toBe('nord')
  })
  it('con «Sistema», usa el preferido del tipo que pide el sistema operativo', () => {
    expect(resolveTheme('system', system, true)).toBe('dracula')
    expect(resolveTheme('system', system, false)).toBe('solarized-light')
  })
})
