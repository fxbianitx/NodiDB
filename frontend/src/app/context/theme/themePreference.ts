import { DEFAULT_THEME, getTheme, isThemeId, type ThemeId, type ThemeKind } from './themes.registry'

/** Un tema concreto o «Sistema»: el tema oscuro o claro preferido según el sistema operativo. */
export type ThemePreference = ThemeId | 'system'
export type SystemThemes = Record<ThemeKind, ThemeId>

/** Claves de localStorage. index.html las lee antes de pintar para no parpadear. */
export const THEME_STORAGE_KEY = 'appname-theme'
export const SYSTEM_THEMES_STORAGE_KEY = 'appname-theme-system'
export const APPLIED_THEME_STORAGE_KEY = 'appname-theme-applied'

/** Lee la preferencia guardada. Las versiones anteriores guardaban 'dark' / 'light': se migran. */
export function parsePreference(raw: string | null): ThemePreference {
  if (raw === 'dark' || raw === 'light') return DEFAULT_THEME[raw]
  return isThemeId(raw) ? raw : 'system'
}

/** Temas preferidos para «Sistema»; cada uno debe existir y ser del tipo correcto. */
export function parseSystemThemes(raw: string | null): SystemThemes {
  let v: Partial<Record<ThemeKind, unknown>> = {}
  try {
    v = (raw ? JSON.parse(raw) : {}) as typeof v
  } catch {
    /* valor corrupto: se usan los de por defecto */
  }
  const pick = (kind: ThemeKind): ThemeId => {
    const id = v?.[kind]
    return isThemeId(id) && getTheme(id).kind === kind ? id : DEFAULT_THEME[kind]
  }
  return { dark: pick('dark'), light: pick('light') }
}

/** Tema que se aplica: el elegido o, con «Sistema», el preferido del tipo que pide el sistema operativo. */
export const resolveTheme = (pref: ThemePreference, system: SystemThemes, osDark: boolean): ThemeId =>
  pref === 'system' ? system[osDark ? 'dark' : 'light'] : pref
