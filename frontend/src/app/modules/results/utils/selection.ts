import type { CellPos, CellRange } from '../types/results.types'

export const normalizeRange = (a: CellPos, b: CellPos): CellRange => ({
  r1: Math.min(a.row, b.row),
  r2: Math.max(a.row, b.row),
  c1: Math.min(a.col, b.col),
  c2: Math.max(a.col, b.col),
})

export const clampPos = (p: CellPos, rows: number, cols: number): CellPos => ({
  row: Math.min(Math.max(0, p.row), Math.max(0, rows - 1)),
  col: Math.min(Math.max(0, p.col), Math.max(0, cols - 1)),
})
