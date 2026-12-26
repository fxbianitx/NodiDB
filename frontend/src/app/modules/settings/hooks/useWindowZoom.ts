import { useEffect } from 'react'
import { setWindowZoom } from '@/app/context/window/platformWindow'
import { useSettingsStore } from '../state/settingsStore'
import { nextZoomLevel, zoomFactor, zoomKeyAction, type ZoomAction } from '../utils/zoom'
import { txt } from '../i18n'

/** Acerca, aleja o restablece el zoom. Es un ajuste guardado: lo recuerdan la app y todas sus ventanas. */
export function applyZoom(action: ZoomAction): void {
  const { zoomLevel, setZoomLevel } = useSettingsStore.getState()
  setZoomLevel(nextZoomLevel(zoomLevel, action))
}

/**
 * Aplica el zoom guardado y atiende Ctrl + / Ctrl − / Ctrl 0 (⌘ en Mac) en toda la ventana. Escucha en la fase de
 * captura para que funcione igual con el foco en el editor SQL, en la rejilla o en un campo de texto, como en VS Code.
 */
export function useWindowZoom(): void {
  const level = useSettingsStore((s) => s.zoomLevel)

  useEffect(() => {
    setWindowZoom(zoomFactor(level)).catch((e: unknown) => console.warn(txt.useWindowZoom.couldntApplyTheWindowZoom, e))
  }, [level])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = zoomKeyAction(e)
      if (!action) return
      e.preventDefault()
      e.stopPropagation()
      applyZoom(action)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}
