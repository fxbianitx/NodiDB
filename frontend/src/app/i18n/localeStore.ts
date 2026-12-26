import { create } from 'zustand'
import { initialPreference, LANGUAGE_STORAGE_KEY, localeOf, resolveLocale, type LanguagePreference, type Locale } from './language'

interface LocaleState {
  /** Lo que eligió el usuario: un idioma o «Sistema». */
  preference: LanguagePreference
  /** Idioma aplicado ahora. */
  locale: Locale
}

const systemLanguage = (): string | undefined => (typeof navigator === 'undefined' ? undefined : navigator.language)

const stateFor = (preference: LanguagePreference): LocaleState => ({ preference, locale: resolveLocale(preference, systemLanguage()) })

/** Se lee antes de pintar: los textos ya salen en su idioma en el primer fotograma. */
function load(): LocaleState {
  if (typeof window === 'undefined') return { preference: 'es', locale: 'es' } // tests, sin navegador
  try {
    const preference = initialPreference(localStorage.getItem(LANGUAGE_STORAGE_KEY), Object.keys(localStorage))
    localStorage.setItem(LANGUAGE_STORAGE_KEY, preference)
    return stateFor(preference)
  } catch {
    return stateFor('system') /* localStorage no disponible */
  }
}

const useLocaleStore = create<LocaleState>(load)

const applyToDocument = ({ locale }: LocaleState): void => {
  if (typeof document !== 'undefined') document.documentElement.lang = locale
}
applyToDocument(useLocaleStore.getState())
useLocaleStore.subscribe(applyToDocument)

export const getLocale = (): Locale => useLocaleStore.getState().locale

/** Para `Intl`: la variante regional del sistema (es-MX, en-GB…) si es del idioma elegido. */
export const intlLocale = (): string => {
  const system = systemLanguage()
  return system && localeOf(system) === getLocale() && system.toLowerCase().startsWith(getLocale()) ? system : getLocale()
}

/** Idioma actual; además, vuelve a pintar el componente al cambiarlo (imprescindible en los `memo`). */
export const useLocale = (): Locale => useLocaleStore((s) => s.locale)

export const useLanguagePreference = (): LanguagePreference => useLocaleStore((s) => s.preference)

export const onLocaleChange = (listener: (locale: Locale) => void): (() => void) =>
  useLocaleStore.subscribe((s, prev) => {
    if (s.locale !== prev.locale) listener(s.locale)
  })

export function setLanguage(preference: LanguagePreference): void {
  useLocaleStore.setState(stateFor(preference))
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, preference)
  } catch {
    /* almacenamiento no disponible: el cambio dura hasta cerrar la ventana */
  }
}

if (typeof window !== 'undefined') {
  // Varias ventanas: el idioma elegido en una se aplica en todas.
  window.addEventListener('storage', (e) => {
    if (e.key === LANGUAGE_STORAGE_KEY) useLocaleStore.setState(stateFor(initialPreference(e.newValue, [])))
  })
  // El sistema cambió de idioma con la app abierta.
  window.addEventListener('languagechange', () => useLocaleStore.setState((s) => stateFor(s.preference)))
}
