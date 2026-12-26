import type { Column, Row } from '@tanstack/react-table'
import { useMemo } from 'react'
import type { CellRange, GridColumn, SelectionStats } from '../types/results.types'
import { isNumericType } from '../utils/formatCell'

const toNumber = (v: unknown, dataType: string): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && isNumericType(dataType) && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

/** El valor tal cual si es un entero que JavaScript redondearía. */
const exact = (v: unknown, n: number): number | bigint =>
  typeof v === 'string' && !Number.isSafeInteger(n) && /^\s*[+-]?\d+\s*$/.test(v) ? BigInt(v.trim().replace(/^\+/, '')) : n

/** Recuento y (si hay números) suma, media, mínimo y máximo de la selección; memorizado. */
export function useSelectionStats(
  rows: Row<unknown[]>[],
  leaves: Column<unknown[], unknown>[],
  columns: GridColumn[],
  range: CellRange | null,
): SelectionStats | null {
  return useMemo(() => {
    if (!range) return null
    const count = (range.r2 - range.r1 + 1) * (range.c2 - range.c1 + 1)
    if (count < 2) return null
    let n = 0, sum = 0
    let min: number | bigint = Infinity, max: number | bigint = -Infinity
    const cols = leaves.slice(range.c1, range.c2 + 1).map((l) => ({ i: Number(l.id), type: columns[Number(l.id)]?.dataType ?? '' }))
    for (let r = range.r1; r <= range.r2; r++) {
      const original = rows[r]?.original
      if (!original) continue
      for (const c of cols) {
        const v = toNumber(original[c.i], c.type)
        if (v === null) continue
        n++
        sum += v
        const precise = exact(original[c.i], v)
        if (precise < min) min = precise
        if (precise > max) max = precise
      }
    }
    return { count, numeric: n > 0 ? { n, sum, avg: sum / n, min, max } : null }
  }, [rows, leaves, columns, range])
}
