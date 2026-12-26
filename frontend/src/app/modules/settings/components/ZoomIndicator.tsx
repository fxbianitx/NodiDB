import { ZoomIn, ZoomOut } from 'lucide-react'
import { Tooltip } from '@/app/components/ui'
import { applyZoom } from '../hooks/useWindowZoom'
import { useSettingsStore } from '../state/settingsStore'
import { ZOOM_SHORTCUTS, zoomPercent } from '../utils/zoom'
import { txt } from '../i18n'
import { common } from '@/app/i18n'

/** Indicador de la barra de estado, como el de VS Code: solo aparece si el zoom no es 100 % y al pulsarlo lo restablece. */
export default function ZoomIndicator() {
  const level = useSettingsStore((s) => s.zoomLevel)
  if (level === 0) return null
  const Icon = level > 0 ? ZoomIn : ZoomOut
  return (
    <Tooltip content={txt.zoomIndicator.windowZoomClickToGo} shortcut={ZOOM_SHORTCUTS.reset} side="top">
      <button
        type="button"
        onClick={() => applyZoom('reset')}
        aria-label={txt.zoomIndicator.windowZoomReset(zoomPercent(level))}
        className="flex h-5 cursor-pointer items-center gap-1 rounded px-1 font-mono transition-colors hover:bg-hover hover:text-text"
      >
        <Icon size={12} />
        {common.format.percent(zoomPercent(level))}
      </button>
    </Tooltip>
  )
}
