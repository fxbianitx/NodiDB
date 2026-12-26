import { lazy } from 'react'
// API pública del módulo settings: lo único que otros módulos pueden importar.
import './commands/settingsCommands'

// Página cargada bajo demanda: su código (y el de sus dependencias pesadas) no entra en el arranque.
export const SettingsPage = lazy(() => import('./pages/SettingsPage'))
export { default as ThemeMenu } from './components/ThemeMenu'
export { default as ThemePicker } from './components/ThemePicker'
export { default as ZoomIndicator } from './components/ZoomIndicator'
export { useApplySettings, useEditorSettings, useQuerySettings, useGridSettings, useDiagramSettings, useUpdateSettings, useRowHeight, getQuerySettings, getEditorSettings, getDiagramSettings } from './hooks/useSettings'
export type { AppSettings, EditorSettings, QuerySettings, GridSettings, DiagramSettings, SettingsSection, ErTheme, ErThemeInfo, ErNotation } from './types/settings.types'
export { ROW_LIMIT_CHOICES, UNLIMITED_ROW_CAP } from './constants/settings.constants'
export { APP_VERSION } from './constants/settings.constants'
