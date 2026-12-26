import { useEffect } from 'react'
import { DENSITY_ROW_EXTRA } from '../constants/settings.constants'
import { useSettingsStore } from '../state/settingsStore'
import { useWindowZoom } from './useWindowZoom'

export const useEditorSettings = () => useSettingsStore((s) => s.editor)
export const useQuerySettings = () => useSettingsStore((s) => s.queries)
export const useGridSettings = () => useSettingsStore((s) => s.grid)
export const useDiagramSettings = () => useSettingsStore((s) => s.diagram)
export const useUpdateSettings = () => useSettingsStore((s) => s.updates)

/** Altura de fila según la densidad (para listas virtualizadas). */
export const useRowHeight = (base: number): number =>
  useSettingsStore((s) => base + (s.density === 'normal' ? DENSITY_ROW_EXTRA : 0))

/** Lectura puntual fuera de React (p. ej. al ejecutar una consulta). */
export const getQuerySettings = () => useSettingsStore.getState().queries
export const getEditorSettings = () => useSettingsStore.getState().editor
export const getDiagramSettings = () => useSettingsStore.getState().diagram

/** Aplica al momento la fuente de la interfaz, la densidad y el zoom de la ventana a todo el documento. */
export function useApplySettings(): void {
  const uiFontSize = useSettingsStore((s) => s.uiFontSize)
  const density = useSettingsStore((s) => s.density)
  const parentColor = useSettingsStore((s) => s.diagram.parentColor)
  const childColor = useSettingsStore((s) => s.diagram.childColor)
  useWindowZoom()
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--fs-ui', `${uiFontSize}px`)
    root.style.setProperty('--fs-ui-sm', `${Math.max(11, uiFontSize - 1)}px`)
    root.dataset.density = density
  }, [uiFontSize, density])
  // Colores personalizados del diagrama: sustituyen a los del tema; null vuelve al del tema.
  useEffect(() => {
    const root = document.documentElement
    const apply = (name: string, value: string | null) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name))
    apply('--er-parent', parentColor)
    apply('--er-child', childColor)
  }, [parentColor, childColor])
}
