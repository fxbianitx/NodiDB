import { isMac } from './platform'

/** Atajos neutrales de plataforma: "mod" = ⌘ en Mac, Ctrl en Windows/Linux. */
export const SHORTCUTS = {
  toggleSidebar: 'mod+b',
  toggleBottomPanel: 'mod+j',
  newQuery: 'mod+t',
  closeTab: 'mod+w',
  reopenTab: 'mod+shift+t',
  commandPalette: 'mod+k',
  newWindow: 'mod+shift+n',
  switchConnection: 'mod+o',
  settings: 'mod+,',
  viewExplorer: 'mod+1',
  viewHistory: 'mod+2',
  viewSaved: 'mod+3',
  runQuery: 'mod+enter',
  runCurrent: 'mod+shift+enter',
  formatSql: 'mod+shift+f',
  saveQuery: 'mod+s',
  nextTab: 'ctrl+tab',
  prevTab: 'ctrl+shift+tab',
} as const

/**
 * Atajos extra que la gente espera en cada sistema, además del principal (que es el que se muestra en menús y
 * botones). En Windows: F5 para ejecutar (SSMS, DBeaver), Ctrl+F4 para cerrar y Ctrl+AvPág/RePág para cambiar
 * de pestaña; en Mac, ⌘⌥→/← como en Safari y Chrome.
 */
const ALTERNATES: Partial<Record<string, { mac?: string[]; pc?: string[] }>> = {
  [SHORTCUTS.runQuery]: { pc: ['f5'] },
  [SHORTCUTS.closeTab]: { pc: ['ctrl+f4'] },
  [SHORTCUTS.nextTab]: { mac: ['mod+alt+arrowright'], pc: ['ctrl+pagedown'] },
  [SHORTCUTS.prevTab]: { mac: ['mod+alt+arrowleft'], pc: ['ctrl+pageup'] },
}

/** Atajos alternativos de este sistema para un atajo principal. */
export function alternateShortcuts(shortcut: string, mac: boolean = isMac()): string[] {
  const alt = ALTERNATES[shortcut]
  return (mac ? alt?.mac : alt?.pc) ?? []
}

export function matchesShortcut(e: KeyboardEvent, shortcut: string, mac: boolean = isMac()): boolean {
  const parts = shortcut.toLowerCase().split('+')
  const key = parts[parts.length - 1]
  const mod = parts.includes('mod')
  const wantMeta = mod && mac
  const wantCtrl = parts.includes('ctrl') || (mod && !mac)
  return (
    e.metaKey === wantMeta &&
    e.ctrlKey === wantCtrl &&
    e.shiftKey === parts.includes('shift') &&
    e.altKey === parts.includes('alt') &&
    e.key.toLowerCase() === key
  )
}

/** El atajo principal o cualquiera de sus alternativos de este sistema. */
export function matchesAnyShortcut(e: KeyboardEvent, shortcut: string, mac: boolean = isMac()): boolean {
  return [shortcut, ...alternateShortcuts(shortcut, mac)].some((s) => matchesShortcut(e, s, mac))
}

/**
 * Atajos del navegador de Windows/Linux (WebView2, WebKitGTK) que no tienen sentido en la app: recargar
 * (perdería las pestañas), imprimir, guardar la página, abrir archivo, buscar en la página, historial, código
 * fuente… En macOS el visor no los tiene (y ⌘H, ⌘Q… son del sistema), así que no se toca nada.
 */
const BROWSER_SHORTCUTS = ['f5', 'ctrl+r', 'ctrl+shift+r', 'ctrl+f5', 'ctrl+p', 'ctrl+s', 'ctrl+o', 'ctrl+f', 'ctrl+g', 'ctrl+h', 'ctrl+u', 'f3', 'f7']

export function isBrowserShortcut(e: KeyboardEvent, mac: boolean = isMac()): boolean {
  return !mac && BROWSER_SHORTCUTS.some((s) => matchesShortcut(e, s, mac))
}
