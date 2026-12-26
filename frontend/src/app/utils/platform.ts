import { common } from '@/app/i18n'

export type Platform = 'mac' | 'windows' | 'linux'

export function detectPlatform(): Platform {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  const source = `${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`.toLowerCase()
  if (source.includes('mac')) return 'mac'
  if (source.includes('win')) return 'windows'
  return 'linux'
}

export const isMac = (): boolean => detectPlatform() === 'mac'

const MAC_KEYS: Record<string, string> = {
  mod: '⌘',
  ctrl: '⌃',
  alt: '⌥',
  shift: '⇧',
  enter: '↵',
  backspace: '⌫',
  esc: 'Esc',
  escape: 'Esc',
  tab: '⇥',
  arrowleft: '←',
  arrowright: '→',
  pageup: '⇞',
  pagedown: '⇟',
  plus: '+',
}
const PC_KEYS: Record<string, string> = {
  mod: 'Ctrl',
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Shift',
  enter: 'Enter',
  backspace: 'Backspace',
  esc: 'Esc',
  escape: 'Esc',
  tab: 'Tab',
  arrowleft: '←',
  arrowright: '→',
  get pageup() { return common.platform.pgUp },
  get pagedown() { return common.platform.pgDn },
  plus: '+',
}

/** Convierte "mod+shift+p" en ["⌘","⇧","P"] (Mac) o ["Ctrl","Shift","P"] (Windows/Linux). */
export function formatShortcut(shortcut: string, mac: boolean = isMac()): string[] {
  const map = mac ? MAC_KEYS : PC_KEYS
  return shortcut.split('+').map((k) => {
    const key = k.trim().toLowerCase()
    return map[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1))
  })
}

/** Atajo como texto: «⌘S» en Mac, «Ctrl+S» en Windows/Linux (para frases, fuera de `Kbd`). */
export function shortcutLabel(shortcut: string, mac: boolean = isMac()): string {
  return formatShortcut(shortcut, mac).join(mac ? '' : '+')
}
