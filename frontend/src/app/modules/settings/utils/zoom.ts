import { isMac } from '@/app/utils/platform'

/**
 * Zoom de la ventana como en VS Code (`window.zoomLevel`): un nivel entero y cada paso multiplica por 1,2.
 * Nivel 0 = 100 %, 1 = 120 %, 2 = 144 %, −1 ≈ 83 %. Se limita a un rango en el que la interfaz sigue siendo útil.
 */
export const ZOOM_MIN = -3
export const ZOOM_MAX = 5
const STEP = 1.2

/** Atajos que se muestran en menús y en la paleta («plus» se dibuja como «+»). */
export const ZOOM_SHORTCUTS = { in: 'mod+plus', out: 'mod+-', reset: 'mod+0' } as const

export type ZoomAction = keyof typeof ZOOM_SHORTCUTS

export const zoomFactor = (level: number): number => STEP ** level

export const zoomPercent = (level: number): number => Math.round(zoomFactor(level) * 100)

export function nextZoomLevel(level: number, action: ZoomAction): number {
  if (action === 'reset') return 0
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, level + (action === 'in' ? 1 : -1)))
}

type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>

/**
 * Qué atajo de zoom es esta tecla: Ctrl (⌘ en Mac) con «+» o «=», «−» o «0», con o sin Mayús y también los del
 * teclado numérico, para que funcione en cualquier distribución (en la española «+» es una tecla propia; en la
 * de EE. UU. está en «=»). Con Alt no cuenta: en Windows AltGr llega como Ctrl+Alt.
 */
export function zoomKeyAction(e: KeyLike, mac: boolean = isMac()): ZoomAction | null {
  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
  if (!mod || e.altKey) return null
  if (e.key === '+' || e.key === '=') return 'in'
  if (e.key === '-' || e.key === '_') return 'out'
  if (e.key === '0') return 'reset'
  return null
}
