import { Monitor, Palette, SearchCheck, SunMoon, ZoomIn, ZoomOut } from 'lucide-react'
import { registerCommands } from '@/app/commands/commandRegistry'
import { setThemeExternally } from '@/app/context/theme/ThemeContext'
import { applyZoom } from '../hooks/useWindowZoom'
import { openThemePicker } from '../state/themePickerStore'
import { ZOOM_SHORTCUTS } from '../utils/zoom'
import { txt } from '../i18n'

const keywords = ['apariencia', 'colores', 'oscuro', 'claro', 'theme', 'appearance', 'colors', 'dark', 'light']
const zoomKeywords = ['zoom', 'tamaño', 'ampliar', 'reducir', 'escala', 'size', 'enlarge', 'shrink', 'scale']
// Los atajos de zoom los atiende useWindowZoom (admite +, = y el teclado numérico): aquí solo se muestran.
const zoom = { category: 'view', keywords: zoomKeywords, global: true, bindGlobal: false } as const

registerCommands([
  { id: 'theme-pick', get title() { return txt.settingsCommands.colorThemeChoose }, category: 'settings', icon: Palette, keywords, global: true, run: openThemePicker },
  { id: 'theme-system', get title() { return txt.settingsCommands.colorThemeFollowTheSystem }, category: 'settings', icon: Monitor, keywords, global: true, run: () => setThemeExternally('system') },
  { id: 'theme-nodidb-dark', get title() { return txt.settingsCommands.colorThemeNodiDBDark }, category: 'settings', icon: SunMoon, keywords, global: true, run: () => setThemeExternally('nodidb-dark') },
  { id: 'theme-nodidb-light', get title() { return txt.settingsCommands.colorThemeNodiDBLight }, category: 'settings', icon: SunMoon, keywords, global: true, run: () => setThemeExternally('nodidb-light') },
  { id: 'view-zoom-in', get title() { return txt.settingsCommands.viewZoomIn }, icon: ZoomIn, shortcut: ZOOM_SHORTCUTS.in, ...zoom, run: () => applyZoom('in') },
  { id: 'view-zoom-out', get title() { return txt.settingsCommands.viewZoomOut }, icon: ZoomOut, shortcut: ZOOM_SHORTCUTS.out, ...zoom, run: () => applyZoom('out') },
  { id: 'view-zoom-reset', get title() { return txt.settingsCommands.viewResetZoom }, icon: SearchCheck, shortcut: ZOOM_SHORTCUTS.reset, ...zoom, run: () => applyZoom('reset') },
])
