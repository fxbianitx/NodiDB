import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  APPLIED_THEME_STORAGE_KEY, parsePreference, parseSystemThemes, resolveTheme, SYSTEM_THEMES_STORAGE_KEY, THEME_STORAGE_KEY,
  type SystemThemes, type ThemePreference,
} from './themePreference'
import { getTheme, type ThemeId, type ThemeKind } from './themes.registry'

export type { ThemePreference, SystemThemes } from './themePreference'
/** Si el tema aplicado es oscuro o claro (lo usan sonner y React Flow). */
export type ResolvedTheme = ThemeKind

export interface ThemeContextValue {
  /** Lo que eligió el usuario: un tema o «Sistema». */
  preference: ThemePreference
  /** Temas preferidos para «Sistema». */
  systemThemes: SystemThemes
  /** Tema aplicado ahora (atributo data-theme de <html>); incluye la vista previa. */
  themeId: ThemeId
  resolved: ResolvedTheme
  setPreference: (pref: ThemePreference) => void
  setSystemTheme: (kind: ThemeKind, id: ThemeId) => void
  /** Aplica un tema sin guardarlo (selector con vista previa); null vuelve al elegido. */
  preview: (id: ThemeId | null) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

let externalSetter: ((p: ThemePreference) => void) | null = null

/** Permite cambiar el tema desde fuera de React (comandos de la paleta). */
export const setThemeExternally = (p: ThemePreference): void => externalSetter?.(p)

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null /* localStorage no disponible */
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignorar */
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>(() => parsePreference(read(THEME_STORAGE_KEY)))
  const [systemThemes, setSystemThemes] = useState<SystemThemes>(() => parseSystemThemes(read(SYSTEM_THEMES_STORAGE_KEY)))
  const [osDark, setOsDark] = useState(() => media().matches)
  const [previewId, setPreviewId] = useState<ThemeId | null>(null)

  const chosen = resolveTheme(preference, systemThemes, osDark)
  const themeId = previewId ?? chosen
  const resolved = getTheme(themeId).kind

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = themeId
    // La clase .dark se mantiene para la variante dark: de Tailwind.
    root.classList.toggle('dark', resolved === 'dark')
  }, [themeId, resolved])

  // Lo que lee index.html antes de pintar (solo el tema elegido, nunca la vista previa).
  useEffect(() => write(APPLIED_THEME_STORAGE_KEY, JSON.stringify({ id: chosen, kind: getTheme(chosen).kind })), [chosen])

  useEffect(() => {
    const mq = media()
    const onChange = () => setOsDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const setPreference = useCallback((p: ThemePreference) => {
    setPreviewId(null)
    setPref(p)
    write(THEME_STORAGE_KEY, p)
  }, [])

  const setSystemTheme = useCallback((kind: ThemeKind, id: ThemeId) => {
    setSystemThemes((prev) => {
      const next = { ...prev, [kind]: id }
      write(SYSTEM_THEMES_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  // Varias ventanas: el tema elegido en una se aplica en todas.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) setPref(parsePreference(e.newValue))
      if (e.key === SYSTEM_THEMES_STORAGE_KEY) setSystemThemes(parseSystemThemes(e.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    externalSetter = setPreference
    return () => {
      externalSetter = null
    }
  }, [setPreference])

  const value = useMemo(
    () => ({ preference, systemThemes, themeId, resolved, setPreference, setSystemTheme, preview: setPreviewId }),
    [preference, systemThemes, themeId, resolved, setPreference, setSystemTheme],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
