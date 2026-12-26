import { useEffect, useRef, useState } from 'react'

interface Options {
  count: number
  rowHeight: number
  /** Solo virtualiza por encima de este número de filas. */
  threshold?: number
  overscan?: number
  /** Índice a mantener visible (navegación por teclado). */
  activeIndex?: number
}

/** Ventana de filas de altura fija; por debajo del umbral renderiza todas. */
export function useVirtualList({ count, rowHeight, threshold = 500, overscan = 12, activeIndex }: Options) {
  const ref = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewport, setViewport] = useState(600)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setViewport(el.clientHeight || 600)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el || activeIndex === undefined || activeIndex < 0) return
    const top = activeIndex * rowHeight
    if (top < el.scrollTop) el.scrollTop = top
    else if (top + rowHeight > el.scrollTop + el.clientHeight) el.scrollTop = top + rowHeight - el.clientHeight
  }, [activeIndex, rowHeight])

  const enabled = count > threshold
  const start = enabled ? Math.max(0, Math.floor(scrollTop / rowHeight) - overscan) : 0
  const end = enabled ? Math.min(count, Math.ceil((scrollTop + viewport) / rowHeight) + overscan) : count

  return {
    ref,
    onScroll: enabled ? () => setScrollTop(ref.current?.scrollTop ?? 0) : undefined,
    start,
    end,
    padTop: start * rowHeight,
    padBottom: (count - end) * rowHeight,
  }
}
