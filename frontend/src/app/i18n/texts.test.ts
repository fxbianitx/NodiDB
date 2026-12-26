import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { common, defineTexts, perLocale, setLanguage } from '.'
import { formatCompact, formatDecimal, formatRelativeTime } from '../utils/format'

afterEach(() => setLanguage('es'))

const APP = path.resolve(__dirname, '..')
const SPANISH = /[áéíóúñÁÉÍÓÚÑ¿¡«»]|\bcopiad[oa]s?\b|\(copia\)|\bconectad[oa]s?\b|^Mi $/i
/** Datos (nombres de ejemplo, carpeta de versiones antiguas), términos de búsqueda y nombre propio del idioma. */
const ALLOWED = ['api/mockRows.ts', 'utils/connection.ts', 'modules/settings/commands/settingsCommands.ts', 'modules/settings/components/LanguageField.tsx']

const sources = readdirSync(APP, { recursive: true, encoding: 'utf8' })
  .map((f) => f.split(path.sep).join('/'))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))

/** Textos (literales, plantillas y JSX) de un archivo que parecen español, con su línea. */
function spanishTexts(file: string): string[] {
  const sf = ts.createSourceFile(file, readFileSync(path.join(APP, file), 'utf8'), ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (n: ts.Node): void => {
    if ((ts.isStringLiteralLike(n) || ts.isTemplateLiteralToken(n) || ts.isJsxText(n)) && SPANISH.test(n.text))
      found.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${n.text.trim()}`)
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return found
}

describe('textos por idioma', () => {
  it('los textos y los valores por idioma siguen al idioma actual', () => {
    const txt = defineTexts({ es: { a: { hi: 'Hola' } }, en: { a: { hi: 'Hello' } } })
    const label = perLocale((locale) => `${locale}:${txt.a.hi}`)
    expect([txt.a.hi, label()]).toEqual(['Hola', 'es:Hola'])
    setLanguage('en')
    expect([txt.a.hi, label(), common.cancel]).toEqual(['Hello', 'en:Hello', 'Cancel'])
  })

  it('números y tiempos según el idioma', () => {
    const now = Date.parse('2026-12-23T12:00:00Z')
    const view = () => [formatCompact(1234), formatDecimal(1234.5), formatRelativeTime('2026-12-23T10:00:00Z', now)]
    expect(view()).toEqual(['1,2k', '1.234,5', 'hace 2 h'])
    setLanguage('en')
    expect(view()).toEqual(['1.2k', '1,234.5', '2 h ago'])
  })

  it('no hay textos en español fuera de las carpetas i18n', () => {
    const files = sources.filter((f) => !/(^|\/)i18n\/|^modules\/[^/]+\/data\//.test(f) && !ALLOWED.includes(f))
    expect(files.flatMap(spanishTexts)).toEqual([])
  })

  it('los diccionarios en inglés no tienen textos en español', () => {
    const files = sources.filter((f) => /\/en(\/\w+)?\.ts$/.test(f))
    expect(files.length).toBeGreaterThan(10)
    expect(files.flatMap(spanishTexts)).toEqual([])
  })
})
