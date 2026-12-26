/** Idiomas de la interfaz. Para añadir uno: su código aquí y su archivo en cada carpeta `i18n/` (TypeScript avisa si falta). */
export type Locale = 'es' | 'en'
export type LanguagePreference = Locale | 'system'

export const LANGUAGE_STORAGE_KEY = 'appname-language'
/** Claves que ya escribía la app cuando solo estaba en español. */
const OLDER_KEYS_PREFIX = 'appname-'

const isPreference = (v: string | null): v is LanguagePreference => v === 'system' || v === 'es' || v === 'en'

/** Idioma del sistema: español si es el preferido; con cualquier otro, inglés. */
export const localeOf = (systemLanguage: string | undefined): Locale =>
  (systemLanguage ?? '').toLowerCase().split('-')[0] === 'es' ? 'es' : 'en'

export const resolveLocale = (pref: LanguagePreference, systemLanguage: string | undefined): Locale =>
  pref === 'system' ? localeOf(systemLanguage) : pref

/**
 * Preferencia al arrancar. Sin nada guardado: quien ya usaba la app (hay otras claves suyas) sigue en español, y
 * una instalación nueva usa el idioma del sistema.
 */
export function initialPreference(saved: string | null, storedKeys: string[]): LanguagePreference {
  if (isPreference(saved)) return saved
  return storedKeys.some((k) => k.startsWith(OLDER_KEYS_PREFIX) && k !== LANGUAGE_STORAGE_KEY) ? 'es' : 'system'
}
