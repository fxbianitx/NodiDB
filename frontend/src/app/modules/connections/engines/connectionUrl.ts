import type { DraftPatch, EngineDefinition } from './engine.types'

/** Parámetros de la URL que se traducen a campos del formulario. */
const SSL_PARAMS = ['sslmode', 'ssl-mode', 'ssl']

/**
 * Interpreta una URL de conexión (postgresql://usuario:clave@host:5432/base?sslmode=require).
 * Devuelve null si no es válida o el esquema no corresponde al motor.
 */
export function parseConnectionUrl(engine: EngineDefinition, input: string): DraftPatch | null {
  const text = input.trim()
  const scheme = text.split(':', 1)[0]?.toLowerCase()
  if (!engine.url || !scheme || !engine.url.schemes.includes(scheme)) return null
  let url: URL
  try {
    // URL no entiende esquemas desconocidos como "postgresql"; se cambia por http para leerla.
    url = new URL(text.replace(/^[a-z+]+:/i, 'http:'))
  } catch {
    return null
  }
  const patch: DraftPatch = { host: url.hostname }
  if (url.port) patch.port = Number(url.port)
  const path = decodeURIComponent(url.pathname.replace(/^\//, ''))
  if (path) patch.database = path
  if (url.username) patch.user = decodeURIComponent(url.username)
  if (url.password) patch.secrets = { password: decodeURIComponent(url.password) }
  for (const [k, v] of url.searchParams) {
    if (SSL_PARAMS.includes(k.toLowerCase())) patch.sslMode = v.toLowerCase()
  }
  if (scheme === 'https') patch.sslMode = 'on'
  return patch
}
