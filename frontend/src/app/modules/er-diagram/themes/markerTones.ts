import { ER_TONE_COLORS } from '../constants/er.constants'
import type { ErTone } from '../types/er.types'

/** Un juego de marcadores por tono. */
export const MARKER_TONES = (['normal', 'focus', 'parent', 'child'] as const).map((tone) => ({ tone, color: ER_TONE_COLORS[tone] }))

/** Id del marcador `name` para un tono: `er-<name>-<tono>`. */
export const markerId = (name: string, tone: ErTone) => `er-${name}-${tone}`

/** Atributos comunes: unidades del lienzo y orientación con la línea (la +x apunta hacia la tabla). */
export const markerProps = (w: number, h: number, refX = w) =>
  ({ viewBox: `0 0 ${w} ${h}`, refX, refY: h / 2, markerWidth: w, markerHeight: h, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }) as const

/** Contenedor SVG invisible para las definiciones. */
export const MARKERS_SVG = { width: 0, height: 0, 'aria-hidden': true, className: 'absolute' } as const
