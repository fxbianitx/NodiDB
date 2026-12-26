import { useEffect, useRef, type RefObject } from 'react'

const ZONE = 40 // px desde el borde donde se activa
const MAX_SPEED = 24 // px por fotograma, en el borde
const HEADER = 38 // cabecera fija del grid

interface Options {
  scroller: RefObject<HTMLDivElement | null>
  rowHeight: number
  rowCount: number
  dragMode: () => 'cell' | 'row' | null
  /** Fila bajo el puntero tras desplazar (para extender la selección). */
  onRow: (row: number, mode: 'cell' | 'row') => void
}

/**
 * Al arrastrar para seleccionar cerca del borde superior o inferior (40 px), desplaza la rejilla:
 * más rápido cuanto más cerca del borde, y sigue extendiendo la selección.
 */
export function useDragAutoScroll(options: Options): void {
  const latest = useRef(options)
  latest.current = options

  useEffect(() => {
    let y = 0
    let raf = 0
    let running = false

    const tick = () => {
      const { scroller, rowHeight, rowCount, dragMode, onRow } = latest.current
      const el = scroller.current
      const mode = dragMode()
      if (!el || !mode) {
        running = false
        return
      }
      const rect = el.getBoundingClientRect()
      const top = rect.top + HEADER
      const bottom = rect.bottom
      let speed = 0
      if (y < top + ZONE) speed = -Math.min(1, (top + ZONE - y) / ZONE) * MAX_SPEED
      else if (y > bottom - ZONE) speed = Math.min(1, (y - (bottom - ZONE)) / ZONE) * MAX_SPEED
      if (speed !== 0) {
        el.scrollTop += speed
        const row = Math.floor((Math.min(Math.max(y, top), bottom - 1) - top + el.scrollTop) / rowHeight)
        onRow(Math.min(Math.max(0, row), Math.max(0, rowCount - 1)), mode)
      }
      raf = requestAnimationFrame(tick)
    }

    const onMove = (e: MouseEvent) => {
      y = e.clientY
      if (!running && latest.current.dragMode()) {
        running = true
        raf = requestAnimationFrame(tick)
      }
    }
    window.addEventListener('mousemove', onMove)
    return () => {
      window.removeEventListener('mousemove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])
}
