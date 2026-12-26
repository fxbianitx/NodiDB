import { describe, expect, it } from 'vitest'
import { initialPreference, LANGUAGE_STORAGE_KEY, localeOf, resolveLocale } from './language'

describe('idioma al arrancar', () => {
  it('una instalación nueva sigue al sistema', () => {
    expect(initialPreference(null, [])).toBe('system')
  })

  it('quien ya usaba la app sigue en español', () => {
    expect(initialPreference(null, ['appname-settings', 'appname-theme'])).toBe('es')
  })

  it('respeta lo guardado e ignora valores desconocidos', () => {
    expect(initialPreference('en', ['appname-settings'])).toBe('en')
    expect(initialPreference('system', ['appname-settings'])).toBe('system')
    expect(initialPreference('xx', [LANGUAGE_STORAGE_KEY])).toBe('system')
  })

  it('el sistema en español usa español; cualquier otro, inglés', () => {
    expect(['es', 'es-MX', 'ES-es'].map(localeOf)).toEqual(['es', 'es', 'es'])
    expect(['en-US', 'fr-FR', 'est', undefined].map(localeOf)).toEqual(['en', 'en', 'en', 'en'])
  })

  it('una preferencia concreta gana al sistema', () => {
    expect(resolveLocale('es', 'en-US')).toBe('es')
    expect(resolveLocale('en', 'es-ES')).toBe('en')
    expect(resolveLocale('system', 'es-AR')).toBe('es')
  })
})
