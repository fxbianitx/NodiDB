import { useEffect, useRef, type WheelEvent } from 'react'

/** Scroll horizontal con la rueda y mantiene visible la pestaña activa. */
export function useTabScroll(activeTabId: string | null) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!activeTabId) return
    ref.current
      ?.querySelector<HTMLElement>(`[data-tab-id="${activeTabId}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeTabId])

  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (e.deltaY !== 0 && e.deltaX === 0 && ref.current) ref.current.scrollLeft += e.deltaY
  }

  return { ref, onWheel }
}
