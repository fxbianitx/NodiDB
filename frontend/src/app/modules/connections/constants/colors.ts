import type { ConnectionColor } from '../types/connection.types'
import { txt } from '../i18n'

/**
 * Nombre de cada color de conexión. El color en sí lo pone el tema (--conn-*, en src/styles/):
 * usa connectionColorVar() de utils/connection.
 */
export const COLOR_LABELS: Record<ConnectionColor, string> = {
  get red() { return txt.colors.red },
  get orange() { return txt.colors.orange },
  get yellow() { return txt.colors.yellow },
  get green() { return txt.colors.green },
  get blue() { return txt.colors.blue },
  get purple() { return txt.colors.purple },
  get gray() { return txt.colors.gray },
}
