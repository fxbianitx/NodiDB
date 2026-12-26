import en from '@backend-messages/en.json'
import es from '@backend-messages/es.json'
import type { Locale } from './language'
import { getLocale } from './localeStore'

const CATALOGS: Record<Locale, Record<string, string>> = { es, en }

/**
 * Texto de un mensaje de Rust (`AppError.key` y `params`), del catálogo que comparten los dos lados
 * (`backend/messages/`). Sin clave conocida devuelve undefined: se muestra el texto que llegó.
 */
export function backendText(key: string | undefined, params: Record<string, string> = {}): string | undefined {
  const text = key === undefined ? undefined : CATALOGS[getLocale()][key]
  return text?.replace(/\{(\w+)\}/g, (match, name: string) => params[name] ?? match)
}
