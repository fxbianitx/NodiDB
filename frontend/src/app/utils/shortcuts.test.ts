import { describe, expect, it } from 'vitest'
import { formatShortcut, shortcutLabel } from './platform'
import { SHORTCUTS, alternateShortcuts, isBrowserShortcut, matchesAnyShortcut, matchesShortcut } from './shortcuts'

const key = (k: string, mods: Partial<Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>> = {}) =>
  ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods }) as KeyboardEvent

describe('atajos por sistema', () => {
  it('«mod» es ⌘ en Mac y Ctrl en Windows', () => {
    expect(matchesShortcut(key('k', { metaKey: true }), SHORTCUTS.commandPalette, true)).toBe(true)
    expect(matchesShortcut(key('k', { ctrlKey: true }), SHORTCUTS.commandPalette, true)).toBe(false)
    expect(matchesShortcut(key('k', { ctrlKey: true }), SHORTCUTS.commandPalette, false)).toBe(true)
  })
  it('AltGr (Ctrl+Alt en Windows) no dispara atajos de Ctrl', () => {
    expect(matchesShortcut(key('k', { ctrlKey: true, altKey: true }), SHORTCUTS.commandPalette, false)).toBe(false)
  })
  it('alternativos propios de cada sistema', () => {
    expect(matchesAnyShortcut(key('F5'), SHORTCUTS.runQuery, false)).toBe(true)
    expect(matchesAnyShortcut(key('F5'), SHORTCUTS.runQuery, true)).toBe(false)
    expect(matchesAnyShortcut(key('F4', { ctrlKey: true }), SHORTCUTS.closeTab, false)).toBe(true)
    expect(matchesAnyShortcut(key('PageDown', { ctrlKey: true }), SHORTCUTS.nextTab, false)).toBe(true)
    expect(matchesAnyShortcut(key('ArrowRight', { metaKey: true, altKey: true }), SHORTCUTS.nextTab, true)).toBe(true)
    expect(alternateShortcuts(SHORTCUTS.commandPalette, false)).toEqual([])
  })
  it('se muestran como en cada sistema', () => {
    expect(formatShortcut('mod+shift+f', true)).toEqual(['⌘', '⇧', 'F'])
    expect(formatShortcut('mod+shift+f', false)).toEqual(['Ctrl', 'Shift', 'F'])
    expect(formatShortcut('ctrl+pagedown', false)).toEqual(['Ctrl', 'AvPág'])
    expect(shortcutLabel('mod+s', true)).toBe('⌘S')
    expect(shortcutLabel('mod+s', false)).toBe('Ctrl+S')
    expect(shortcutLabel('f5', false)).toBe('F5')
  })
  it('reconoce los atajos del navegador', () => {
    expect(isBrowserShortcut(key('F5'), false)).toBe(true)
    expect(isBrowserShortcut(key('p', { ctrlKey: true }), false)).toBe(true)
    expect(isBrowserShortcut(key('r', { metaKey: true }), true)).toBe(false)
    expect(isBrowserShortcut(key('k', { ctrlKey: true }), false)).toBe(false)
  })
})
