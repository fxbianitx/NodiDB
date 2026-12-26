import { useDiagramSettings } from '@/app/modules/settings'
import { DIAGRAM_THEMES } from './registry'
import type { DiagramTheme } from './types'

/** Estilo de diagrama elegido en Ajustes (NodiDB si el guardado ya no existe). */
export function useDiagramTheme(): DiagramTheme & { id: string } {
  const id = useDiagramSettings().theme
  const theme = DIAGRAM_THEMES[id] ?? DIAGRAM_THEMES.nodidb
  return { ...theme, id: DIAGRAM_THEMES[id] ? id : 'nodidb' }
}
