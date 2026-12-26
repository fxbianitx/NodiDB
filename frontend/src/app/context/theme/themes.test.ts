import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { REQUIRED_THEME_TOKENS } from './themeTokens'
import { THEMES } from './themes.registry'

const STYLES = fileURLToPath(new URL('../../../styles/', import.meta.url))
const read = (file: string) => readFileSync(STYLES + file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** Declaraciones "--x: valor" de los bloques cuyo selector cumple `match`. */
function declarations(css: string, match: (selector: string) => boolean): Map<string, string> {
  const out = new Map<string, string>()
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!match(selector.trim())) continue
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(name, value.trim())
  }
  return out
}

/** Valores finales del tema: derivados y fijos de tokens.css, y encima los del propio tema. */
function themeValues(id: string): Map<string, string> {
  const own = declarations(read(`themes/${id}.css`), (s) => s.includes(`[data-theme='${id}']`))
  const base = declarations(read('tokens.css'), () => true)
  const all = new Map([...base, ...own])
  const resolve = (v: string, depth = 0): string => {
    const ref = /^var\((--[\w-]+)\)$/.exec(v)
    return ref && depth < 10 ? resolve(all.get(ref[1]) ?? v, depth + 1) : v
  }
  return new Map([...all].map(([k, v]) => [k, resolve(v)]))
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Parejas texto/fondo que deben llegar a AA (4.5:1). */
const AA_PAIRS: [string, string[]][] = [
  ['--text', ['--bg', '--bg-sidebar', '--bg-panel']],
  ['--text-muted', ['--bg', '--bg-sidebar', '--bg-panel']],
  ['--text-faint', ['--bg', '--bg-sidebar', '--bg-panel']],
  ...['--accent-text', '--error-text', '--success', '--warning', '--info'].map((t): [string, string[]] => [t, ['--bg', '--bg-panel']]),
  ...['--cell-pk', '--cell-number', '--cell-date', '--cell-bool', '--cell-json', '--cell-secret'].map((t): [string, string[]] => [t, ['--bg']]),
]

/**
 * Parejas con mínimo propio: texto sobre botones de acento y sobre la barra roja de producción (4.2: el rojo
 * original de NodiDB Oscuro da 4.23), y resaltado de padres e hijas en el diagrama (3:1, elementos gráficos).
 */
const MIN_PAIRS: [string, string, number][] = [
  ['--accent-fg', '--accent', 4.2],
  ['--on-solid', '--error', 4.2],
  ['--er-parent', '--er-canvas', 3],
  ['--er-child', '--er-canvas', 3],
  ['--er-parent', '--er-node-bg', 3],
  ['--er-child', '--er-node-bg', 3],
]

describe.each(THEMES)('tema $id', ({ id, kind }) => {
  const css = read(`themes/${id}.css`)
  const values = themeValues(id)

  it('tiene su archivo con el selector y está importado en index.css', () => {
    expect(css).toContain(`[data-theme='${id}']`)
    expect(read('index.css')).toContain(`@import './themes/${id}.css';`)
  })

  it(`declara color-scheme: ${kind}`, () => {
    expect(css).toMatch(new RegExp(`color-scheme:\\s*${kind}`))
  })

  it('define todos los tokens obligatorios', () => {
    const own = declarations(css, (s) => s.includes(`[data-theme='${id}']`))
    expect(REQUIRED_THEME_TOKENS.filter((t) => !own.has(t))).toEqual([])
  })

  it.each(AA_PAIRS)('%s cumple AA sobre sus fondos', (fg, bgs) => {
    for (const bg of bgs) {
      const [f, b] = [values.get(fg), values.get(bg)]
      expect(f, `${fg} debe ser un hexadecimal`).toMatch(/^#[0-9a-f]{6}$/i)
      expect(b, `${bg} debe ser un hexadecimal`).toMatch(/^#[0-9a-f]{6}$/i)
      expect(contrast(f!, b!), `${fg} sobre ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(MIN_PAIRS)('%s sobre %s llega a %d:1', (fg, bg, min) => {
    const [f, b] = [values.get(fg), values.get(bg)]
    expect(f, fg).toMatch(/^#[0-9a-f]{6}$/i)
    expect(b, bg).toMatch(/^#[0-9a-f]{6}$/i)
    expect(contrast(f!, b!)).toBeGreaterThanOrEqual(min)
  })
})
