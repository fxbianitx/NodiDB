#!/usr/bin/env node
// Cambia la versión de NodiDB en todos los sitios a la vez: backend/tauri.conf.json (la que compara el
// actualizador y la que muestra la app), backend/Cargo.toml y frontend/package.json.
//   pnpm version:set 0.2.0
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const version = process.argv[2]
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version ?? '')) {
  console.error('Uso: pnpm version:set X.Y.Z')
  process.exit(1)
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const edit = (file, fn) => {
  const p = path.join(root, file)
  fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8')))
  console.log(`  ${file}`)
}

console.log(`Versión ${version}:`)
edit('backend/tauri.conf.json', (s) => s.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`))
edit('backend/Cargo.toml', (s) => s.replace(/^version = "[^"]*"/m, `version = "${version}"`))
edit('frontend/package.json', (s) => s.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`))
console.log(`\nDespués: compila una vez (actualiza Cargo.lock), haz commit y sube la etiqueta:
  git tag v${version} && git push origin v${version}`)
