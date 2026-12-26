import { common } from '@/app/i18n'

/**
 * Catálogo de temas de color. Cada tema tiene su archivo en src/styles/themes/<id>.css con el
 * selector [data-theme='<id>']; themes.test.ts comprueba que exista y que defina todos los tokens.
 */
export type ThemeKind = 'dark' | 'light'

export interface ThemeInfo {
  id: string
  /** Nombre visible en los Ajustes y en la paleta de comandos. */
  label: string
  /** Si es oscuro o claro: decide la base de Monaco, el color-scheme y la opción «Sistema». */
  kind: ThemeKind
}

export const THEMES = [
  // Oscuros
  { id: 'nodidb-dark', get label() { return common.themesRegistry.nodiDBDark }, kind: 'dark' },
  { id: 'dark-modern', label: 'Dark Modern', kind: 'dark' },
  { id: 'one-dark', label: 'One Dark', kind: 'dark' },
  { id: 'dracula', label: 'Dracula', kind: 'dark' },
  { id: 'monokai', label: 'Monokai', kind: 'dark' },
  { id: 'nord', label: 'Nord', kind: 'dark' },
  { id: 'tokyo-night', label: 'Tokyo Night', kind: 'dark' },
  { id: 'catppuccin-mocha', label: 'Catppuccin Mocha', kind: 'dark' },
  { id: 'gruvbox-dark', get label() { return common.themesRegistry.gruvboxDark }, kind: 'dark' },
  { id: 'solarized-dark', get label() { return common.themesRegistry.solarizedDark }, kind: 'dark' },
  // Claros
  { id: 'nodidb-light', get label() { return common.themesRegistry.nodiDBLight }, kind: 'light' },
  { id: 'light-modern', label: 'Light Modern', kind: 'light' },
  { id: 'github-light', get label() { return common.themesRegistry.gitHubLight }, kind: 'light' },
  { id: 'solarized-light', get label() { return common.themesRegistry.solarizedLight }, kind: 'light' },
  { id: 'catppuccin-latte', label: 'Catppuccin Latte', kind: 'light' },
] as const satisfies readonly ThemeInfo[]

export type ThemeId = (typeof THEMES)[number]['id']

/** Tema que se usa para cada tipo (y para la opción «Sistema»). */
export const DEFAULT_THEME: Record<ThemeKind, ThemeId> = { dark: 'nodidb-dark', light: 'nodidb-light' }

export const isThemeId = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v)

export const getTheme = (id: ThemeId): ThemeInfo => THEMES.find((t) => t.id === id) ?? THEMES[0]

export const themesOfKind = (kind: ThemeKind): ThemeInfo[] => THEMES.filter((t) => t.kind === kind)
