import type { RowTotal } from '../types/table-viewer.types'

/** Una página a medio llenar es la última: el total se sabe sin contar. (Vacía y no siendo la primera, no.) */
export function totalFromPage(offset: number, rows: number, pageSize: number): RowTotal | null {
  return rows < pageSize && (rows > 0 || offset === 0) ? { rows: offset + rows, kind: 'exact' } : null
}

/** ¿Hay página siguiente? Si el total no es exacto, manda que la actual esté llena. */
export const hasNextPage = (total: RowTotal | null, to: number, rows: number, pageSize: number): boolean =>
  rows === pageSize && (total?.kind !== 'exact' || to < total.rows)
