import type { ReactNode } from 'react'
import { useResizeDrag } from '@/app/hooks/useResizeDrag'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'

interface ResizablePanelProps {
  axis: 'horizontal' | 'vertical'
  /** Borde con el tirador. */
  edge: 'start' | 'end'
  /** Tamaño en px; null usa `defaultRatio` del contenedor. */
  size: number | null
  defaultRatio?: number
  min: number
  max?: number
  maxRatio?: number
  onResize: (size: number) => void
  /** Ocupa todo el espacio restante y desactiva el redimensionado. */
  fill?: boolean
  className?: string
  children: ReactNode
}

/** Panel con un tirador en un borde para redimensionarlo con el ratón. */
export function ResizablePanel({
  axis, edge, size, defaultRatio = 0.4, min, max, maxRatio, onResize, fill, className, children,
}: ResizablePanelProps) {
  const { panelRef, onPointerDown, onKeyDown } = useResizeDrag({ axis, edge, min, max, maxRatio, onResize })
  const horizontal = axis === 'horizontal'

  const style = fill
    ? undefined
    : horizontal
      ? { width: size ?? min, minWidth: min, maxWidth: max }
      : {
          height: size ?? `${defaultRatio * 100}%`,
          minHeight: min,
          maxHeight: maxRatio ? `${maxRatio * 100}%` : undefined,
        }

  const handlePos = horizontal
    ? cn('top-0 h-full w-[3px] cursor-col-resize', edge === 'end' ? 'right-0' : 'left-0')
    : cn('left-0 h-[3px] w-full cursor-row-resize', edge === 'end' ? 'bottom-0' : 'top-0')

  return (
    <div ref={panelRef} style={style} className={cn('relative flex min-h-0 min-w-0', fill ? 'flex-1' : 'shrink-0', className)}>
      {children}
      {!fill && (
        <div
          role="separator"
          aria-orientation={horizontal ? 'vertical' : 'horizontal'}
          tabIndex={0}
          aria-label={horizontal ? common.resizablePanels.resizeSidebar : common.resizablePanels.resizeBottomPanel}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
          className={cn('absolute z-20 touch-none outline-none transition-colors hover:bg-accent focus-visible:bg-accent active:bg-accent', handlePos)}
        />
      )}
    </div>
  )
}
