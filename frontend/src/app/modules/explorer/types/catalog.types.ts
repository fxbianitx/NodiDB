import type { ColumnInfo, TableKind } from './explorer.types'

/** Definición compacta de una tabla/vista del catálogo simulado. */
export interface TableSpec {
  schema: string
  name: string
  kind: TableKind
  rows: number
  size: number
  comment?: string
  columns: ColumnInfo[]
  uniques?: string[][]
  extraIndexes?: { name: string; columns: string[]; method?: string }[]
  /** SELECT de la vista (solo vistas). */
  definition?: string
}
