import { useTheme } from '@/app/context/theme/useTheme'
import { getTheme, THEMES, type ThemeInfo } from '@/app/context/theme/themes.registry'
import type { ThemePreference } from '@/app/context/theme/ThemeContext'
import { txt } from '../i18n'

/** Opción de tema para listas y menús: «Sistema» o un tema del catálogo. */
export interface ThemeOption {
  value: ThemePreference
  label: string
  /** Para «Sistema», los dos temas que alterna. */
  detail?: string
}

/** Lo que necesitan los selectores de tema de los Ajustes: preferencia, catálogo y acciones. */
export function useThemeSetting() {
  const theme = useTheme()
  const { dark, light } = theme.systemThemes
  const systemOption: ThemeOption = { value: 'system', label: txt.useThemeSetting.system, detail: `${getTheme(dark).label} / ${getTheme(light).label}` }
  const group = (kind: ThemeInfo['kind']): ThemeOption[] =>
    THEMES.filter((t) => t.kind === kind).map((t) => ({ value: t.id, label: t.label }))
  return { ...theme, systemOption, darkOptions: group('dark'), lightOptions: group('light') }
}
