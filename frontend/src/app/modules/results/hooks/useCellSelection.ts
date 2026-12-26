import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { CellPos, CellRange } from '../types/results.types'
import { clampPos, normalizeRange } from '../utils/selection'

const PAGE = 20

/** Celda activa, rango seleccionado y navegación por teclado. */
export function useCellSelection(rowCount: number, colCount: number) {
  const [sel, setSel] = useState<{ anchor: CellPos; focus: CellPos } | null>(null)
  /** Modo de arrastre en curso: celdas sueltas o filas completas (arrastrando por el #). */
  const dragging = useRef<'cell' | 'row' | null>(null)

  useEffect(() => {
    const stop = () => (dragging.current = null)
    window.addEventListener('mouseup', stop)
    return () => window.removeEventListener('mouseup', stop)
  }, [])

  const clamp = useCallback((p: CellPos) => clampPos(p, rowCount, colCount), [rowCount, colCount])

  const selectCell = useCallback(
    (pos: CellPos, extend = false) =>
      setSel((s) => {
        const focus = clamp(pos)
        return { anchor: extend && s ? s.anchor : focus, focus }
      }),
    [clamp],
  )

  const selectRow = useCallback(
    (row: number, extend = false) =>
      setSel((s) => ({
        anchor: { row: extend && s ? s.anchor.row : row, col: 0 },
        focus: { row, col: Math.max(0, colCount - 1) },
      })),
    [colCount],
  )

  const selectColumn = useCallback(
    (col: number) => setSel({ anchor: { row: 0, col }, focus: { row: Math.max(0, rowCount - 1), col } }),
    [rowCount],
  )

  const selectAll = useCallback(
    () => setSel({ anchor: { row: 0, col: 0 }, focus: { row: Math.max(0, rowCount - 1), col: Math.max(0, colCount - 1) } }),
    [rowCount, colCount],
  )

  const range: CellRange | null = useMemo(() => {
    if (!sel || rowCount === 0 || colCount === 0) return null
    return normalizeRange(clampPos(sel.anchor, rowCount, colCount), clampPos(sel.focus, rowCount, colCount))
  }, [sel, rowCount, colCount])

  const active = useMemo(() => (sel && range ? clampPos(sel.focus, rowCount, colCount) : null), [sel, range, rowCount, colCount])

  /** Devuelve true si la tecla se gestionó. */
  const onKeyDown = (e: KeyboardEvent): boolean => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'a') return selectAll(), true
    if (e.key === 'Escape') return setSel(null), true
    const cur = active ?? { row: 0, col: 0 }
    const deltas: Record<string, CellPos> = {
      ArrowUp: { row: cur.row - 1, col: cur.col }, ArrowDown: { row: cur.row + 1, col: cur.col },
      ArrowLeft: { row: cur.row, col: cur.col - 1 }, ArrowRight: { row: cur.row, col: cur.col + 1 },
      PageUp: { row: cur.row - PAGE, col: cur.col }, PageDown: { row: cur.row + PAGE, col: cur.col },
      Home: { row: mod ? 0 : cur.row, col: 0 }, End: { row: mod ? rowCount - 1 : cur.row, col: colCount - 1 },
    }
    const next = deltas[e.key]
    if (!next) return false
    selectCell(next, e.shiftKey)
    return true
  }

  return {
    range,
    active,
    selectCell,
    selectRow,
    selectColumn,
    selectAll,
    clear: () => setSel(null),
    contains: (row: number, col: number) => Boolean(range && row >= range.r1 && row <= range.r2 && col >= range.c1 && col <= range.c2),
    beginDrag: (mode: 'cell' | 'row' = 'cell') => (dragging.current = mode),
    dragMode: () => dragging.current,
    onKeyDown,
  }
}

export type CellSelection = ReturnType<typeof useCellSelection>
