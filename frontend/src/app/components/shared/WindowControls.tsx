import { Copy, Minus, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { onMaximizedChange, windowAction } from '@/app/context/window'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'

const base = 'flex h-full w-[46px] items-center justify-center text-muted transition-colors outline-none focus-visible:bg-hover'

/** Minimizar, maximizar/restaurar y cerrar, al estilo de Windows 11 (la ventana no tiene marco del sistema). */
export default function WindowControls() {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    let stop: (() => void) | undefined
    let cancelled = false
    void onMaximizedChange(setMaximized).then((unlisten) => (cancelled ? unlisten() : (stop = unlisten)))
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])
  return (
    <div className="flex h-full shrink-0 items-stretch">
      <button type="button" aria-label={common.windowControls.minimize} title={common.windowControls.minimize} className={cn(base, 'hover:bg-hover hover:text-text')} onClick={() => void windowAction('minimize')}>
        <Minus size={15} strokeWidth={1.25} />
      </button>
      <button
        type="button"
        aria-label={maximized ? common.windowControls.restore : common.windowControls.maximize}
        title={maximized ? common.windowControls.restore : common.windowControls.maximize}
        className={cn(base, 'hover:bg-hover hover:text-text')}
        onClick={() => void windowAction('toggleMaximize')}
      >
        {maximized ? <Copy size={12} strokeWidth={1.25} className="-scale-x-100" /> : <Square size={12} strokeWidth={1.25} />}
      </button>
      <button type="button" aria-label={common.close} title={common.close} className={cn(base, 'hover:bg-window-close hover:text-on-solid')} onClick={() => void windowAction('close')}>
        <X size={16} strokeWidth={1.25} />
      </button>
    </div>
  )
}
