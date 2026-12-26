import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, p), 'utf8')

describe('Monaco reducido', () => {
  it('incluye todas las funciones del editor de la versión instalada (salvo lenguajes)', () => {
    const main = read('../../../../node_modules/monaco-editor/esm/vs/editor/editor.main.js')
    const ours = read('./monacoEditor.ts')
    const expected = [...main.matchAll(/^import '(\.[^']+)';$/gm)]
      .map((m) => m[1])
      .filter((p) => !p.includes('languages/'))
      .map((p) => (p.startsWith('./') ? `editor/${p.slice(2)}` : p.slice(3)))
    const missing = expected.filter((p) => !ours.includes(`'@monaco/${p}'`))
    expect(missing).toEqual([])
  })
  it('no usa la copia de dompurify que Monaco lleva dentro (tiene avisos de seguridad)', () => {
    // vite.config.ts cambia esta ruta exacta por el paquete corregido: si Monaco la mueve, el cambio dejaría de hacer efecto.
    const user = read('../../../../node_modules/monaco-editor/esm/vs/base/browser/domSanitize.js')
    expect(user).toContain("from './dompurify/dompurify.js'")
    expect(read('../../../../vite.config.ts')).toContain("find: './dompurify/dompurify.js', replacement: 'dompurify'")
  })
})
