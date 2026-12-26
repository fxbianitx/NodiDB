import type { PaletteMode } from '../types/palette.types'

const PREFIXES: Record<string, PaletteMode> = { '>': 'actions', '@': 'tables', '#': 'queries' }

/** ">" solo acciones, "@" solo tablas, "#" solo consultas guardadas. */
export function parseQuery(raw: string): { mode: PaletteMode; text: string } {
  const mode = PREFIXES[raw[0] ?? '']
  return mode ? { mode, text: raw.slice(1).trim() } : { mode: 'all', text: raw.trim() }
}
