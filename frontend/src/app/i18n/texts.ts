import type { Locale } from './language'
import { getLocale } from './localeStore'

/**
 * Une los textos de un módulo en sus idiomas. El objeto que devuelve siempre lee el idioma actual, así que sirve
 * igual en componentes, hooks, stores y utils: `txt.saveDialog.title`.
 *
 * Ojo con las constantes: `{ label: txt.a.b }` a nivel de módulo se queda con el idioma del arranque. Ahí va un
 * getter (`get label() { return txt.a.b }`) o `perLocale`.
 */
export function defineTexts<T extends object>(byLocale: Record<Locale, T>): Readonly<T> {
  const live = {} as T
  for (const key of Object.keys(byLocale.es) as (keyof T)[]) {
    Object.defineProperty(live, key, { enumerable: true, get: () => byLocale[getLocale()][key] })
  }
  return live
}

/** Un valor que depende del idioma (una lista de opciones, un `Intl.*`): se crea una vez por idioma. */
export function perLocale<T>(create: (locale: Locale) => T): () => T {
  const cache = new Map<Locale, T>()
  return () => {
    const locale = getLocale()
    let value = cache.get(locale)
    if (value === undefined) {
      value = create(locale)
      cache.set(locale, value)
    }
    return value
  }
}
