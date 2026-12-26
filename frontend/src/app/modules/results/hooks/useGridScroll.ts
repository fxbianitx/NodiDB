import type { Virtualizer } from '@tanstack/react-virtual'
import { useEffect, type RefObject } from 'react'
import type { CellPos } from '../types/results.types'

/** Mantiene visible la celda activa (navegación con teclado), en vertical y en horizontal. */
export function useGridScroll(
  scroller: RefObject<HTMLDivElement | null>,
  virtualizer: Virtualizer<HTMLDivElement, Element>,
  active: CellPos | null,
  widths: number[],
  numberWidth: number,
  bottomSpace: number,
) {
  useEffect(() => {
    const el = scroller.current
    if (!el || !active) return
    virtualizer.scrollToIndex(active.row, { align: 'auto' })
    const left = widths.slice(0, active.col).reduce((a, b) => a + b, 0)
    const right = left + (widths[active.col] ?? 0)
    if (left < el.scrollLeft) el.scrollLeft = left
    else if (right + numberWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = right + numberWidth - el.clientWidth
  }, [active?.row, active?.col, bottomSpace]) // eslint-disable-line react-hooks/exhaustive-deps
}
