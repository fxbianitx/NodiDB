import { describe, expect, it } from 'vitest'
import { nextZoomLevel, ZOOM_MAX, ZOOM_MIN, zoomKeyAction, zoomPercent } from './zoom'

const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...mods })

describe('zoom de la ventana', () => {
  it('usa los mismos pasos que VS Code', () => {
    expect([-1, 0, 1, 2].map(zoomPercent)).toEqual([83, 100, 120, 144])
  })

  it('acerca, aleja y restablece sin salirse del rango', () => {
    expect(nextZoomLevel(0, 'in')).toBe(1)
    expect(nextZoomLevel(0, 'out')).toBe(-1)
    expect(nextZoomLevel(3, 'reset')).toBe(0)
    expect(nextZoomLevel(ZOOM_MAX, 'in')).toBe(ZOOM_MAX)
    expect(nextZoomLevel(ZOOM_MIN, 'out')).toBe(ZOOM_MIN)
  })

  it('reconoce Ctrl con +, =, − y 0 en Windows (teclado español, de EE. UU. y numérico)', () => {
    expect(zoomKeyAction(key('+', { ctrlKey: true }), false)).toBe('in')
    expect(zoomKeyAction(key('=', { ctrlKey: true }), false)).toBe('in')
    expect(zoomKeyAction(key('-', { ctrlKey: true }), false)).toBe('out')
    expect(zoomKeyAction(key('0', { ctrlKey: true }), false)).toBe('reset')
  })

  it('en Mac usa ⌘ y no Ctrl', () => {
    expect(zoomKeyAction(key('+', { metaKey: true }), true)).toBe('in')
    expect(zoomKeyAction(key('+', { ctrlKey: true }), true)).toBeNull()
  })

  it('ignora otras teclas, la falta de Ctrl y AltGr (Ctrl+Alt)', () => {
    expect(zoomKeyAction(key('+'), false)).toBeNull()
    expect(zoomKeyAction(key('1', { ctrlKey: true }), false)).toBeNull()
    expect(zoomKeyAction(key('+', { ctrlKey: true, altKey: true }), false)).toBeNull()
  })
})
