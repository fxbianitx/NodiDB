import {
  AUTOFIT_SAMPLE_ROWS, CELL_PADDING, CHAR_WIDTH, HEADER_CHROME, HEADER_ICON_WIDTH, HEADER_SORT_WIDTH, MAX_INITIAL_WIDTH,
  MIN_COLUMN_WIDTH, MIN_INITIAL_WIDTH, TYPE_CHAR_WIDTH, WIDTH_SAMPLE_ROWS,
} from '../constants/grid.constants'
import type { GridColumn } from '../types/results.types'
import { formatCell } from './formatCell'
import { isSecretColumn } from './secretColumn'

/**
 * Ancho que necesita la cabecera para verse entera: nombre con sus iconos (PK, FK, contraseña) y la flecha de orden,
 * o el tipo si es más largo, más el relleno, el botón ⋯ y el asa de redimensionar.
 */
export function headerWidth(column: GridColumn): number {
  const icons = [column.isPrimaryKey, column.foreignKey, isSecretColumn(column.name)].filter(Boolean).length
  const name = column.name.length * CHAR_WIDTH + icons * HEADER_ICON_WIDTH + HEADER_SORT_WIDTH
  const type = column.dataType.length * TYPE_CHAR_WIDTH
  return Math.ceil(Math.max(name, type) + HEADER_CHROME)
}

/**
 * Ancho estimado de una columna (sin medir el DOM): lo que pida la cabecera o la muestra de filas, nunca menos de
 * `min` y, de entrada, no más de MAX_INITIAL_WIDTH.
 */
export function estimateWidth(column: GridColumn, index: number, rows: unknown[][], sample: number, min: number = MIN_COLUMN_WIDTH): number {
  let chars = 0
  const n = Math.min(sample, rows.length)
  for (let i = 0; i < n; i++) chars = Math.max(chars, formatCell(rows[i][index], column.dataType).text.length)
  const content = Math.ceil(chars * CHAR_WIDTH + CELL_PADDING)
  return Math.min(MAX_INITIAL_WIDTH, Math.max(min, headerWidth(column), content))
}

/** Anchos al abrir: como mínimo MIN_INITIAL_WIDTH, haya datos o no. */
export const initialSizes = (columns: GridColumn[], rows: unknown[][]): Record<string, number> =>
  Object.fromEntries(columns.map((c, i) => [String(i), estimateWidth(c, i, rows, WIDTH_SAMPLE_ROWS, MIN_INITIAL_WIDTH)]))

/** Doble clic en el borde: se ajusta a la cabecera y al contenido (puede quedar por debajo del mínimo inicial). */
export const autofitWidth = (column: GridColumn, index: number, rows: unknown[][]): number =>
  estimateWidth(column, index, rows, AUTOFIT_SAMPLE_ROWS)
