import { Minus, Plus } from 'lucide-react'
import { Button, IconButton } from '@/app/components/ui'
import { applyZoom } from '../hooks/useWindowZoom'
import { useSettingsStore } from '../state/settingsStore'
import { ZOOM_MAX, ZOOM_MIN, ZOOM_SHORTCUTS, zoomPercent } from '../utils/zoom'
import { txt } from '../i18n'
import { common } from '@/app/i18n'

/** Alejar · porcentaje · acercar · restablecer (lo mismo que Ctrl −, Ctrl + y Ctrl 0). */
export default function ZoomField() {
  const level = useSettingsStore((s) => s.zoomLevel)
  return (
    <div className="flex items-center gap-1">
      <IconButton size="sm" label={txt.zoomField.zoomOut} shortcut={ZOOM_SHORTCUTS.out} disabled={level <= ZOOM_MIN} onClick={() => applyZoom('out')}>
        <Minus size={13} />
      </IconButton>
      <span className="w-12 text-center font-mono text-[length:var(--fs-ui-sm)] tabular-nums" aria-live="polite">
        {common.format.percent(zoomPercent(level))}
      </span>
      <IconButton size="sm" label={txt.zoomField.zoomIn} shortcut={ZOOM_SHORTCUTS.in} disabled={level >= ZOOM_MAX} onClick={() => applyZoom('in')}>
        <Plus size={13} />
      </IconButton>
      <Button size="sm" variant="ghost" disabled={level === 0} onClick={() => applyZoom('reset')}>
        {txt.zoomField.reset}
      </Button>
    </div>
  )
}
