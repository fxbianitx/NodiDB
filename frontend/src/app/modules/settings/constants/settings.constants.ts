import type { AppSettings, ErThemeInfo, SettingsSection } from '../types/settings.types'
import { formatNumber } from '@/app/utils/format'
import { txt } from '../i18n'

export const DEFAULT_SETTINGS: AppSettings = {
  density: 'compact',
  uiFontSize: 13,
  zoomLevel: 0,
  editor: { fontSize: 13, tabSize: 2, wordWrap: false, lineNumbers: true, minimap: false },
  queries: { defaultRowLimit: 1000, queryTimeoutSec: 60, confirmProduction: true, confirmDestructive: true, warnHeavyQueries: true, heavyQueryRows: 1_000_000, saveHistory: true, maxHistory: 500 },
  grid: { typeColors: true, zebra: false },
  diagram: { theme: 'nodidb', notation: 'full', edgeInfo: 'full', parentColor: null, childColor: null, direction: 'RIGHT', mode: 'all' },
  updates: { autoCheck: true },
}

export const SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: 'appearance', get label() { return txt.settingsConstants.appearance } },
  { id: 'diagram', get label() { return txt.settingsConstants.erDiagram } },
  { id: 'editor', get label() { return txt.settingsConstants.editor } },
  { id: 'queries', get label() { return txt.settingsConstants.queries } },
  { id: 'agents', get label() { return txt.settingsConstants.aiAgents } },
  { id: 'shortcuts', get label() { return txt.settingsConstants.shortcuts } },
  { id: 'about', get label() { return txt.settingsConstants.about } },
]

export const APP_NAME = 'NodiDB'
/** Versión de `backend/tauri.conf.json` (la inyecta Vite al compilar). */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
export const DENSITY_ROW_EXTRA = 4

/** Tope de filas que se cargan de una vez, también sin límite elegido (igual que el backend). */
export const UNLIMITED_ROW_CAP = 10_000

export const ROW_LIMIT_CHOICES: { value: string; label: string }[] = [
  ...[100, 500, 1000, 5000].map((n) => ({ value: String(n), get label() { return txt.settingsConstants.rowLimit(formatNumber(n)) } })),
  { value: 'none', get label() { return txt.settingsConstants.maxRows(formatNumber(UNLIMITED_ROW_CAP)) } },
]

/** Estilos del diagrama ER. Para añadir uno: su entrada aquí, su miniatura (ErThemeThumbs) y su carpeta en er-diagram/themes. */
export const ER_THEMES: ErThemeInfo[] = [
  { id: 'nodidb', label: 'NodiDB', get description() { return txt.settingsConstants.crowsFootThemeColors }, fixedNotation: false },
  {
    id: 'ssms',
    label: 'SQL Server',
    get description() { return txt.settingsConstants.keyAndInfinityJustLike },
    get note() { return txt.settingsConstants.justLikeSqlServerManagement },
    fixedNotation: true,
  },
  {
    id: 'mysql',
    label: 'MySQL',
    get description() { return txt.settingsConstants.likeMySQLWorkbench },
    get note() { return txt.settingsConstants.justLikeMySQLWorkbenchEer },
    fixedNotation: true,
  },
]
