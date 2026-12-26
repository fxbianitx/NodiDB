import type { ColumnInfo } from '@/app/modules/explorer'

const c = (name: string, dataType: string, nullable = false, isPrimaryKey = false): ColumnInfo => ({
  name, dataType, nullable, isPrimaryKey,
})

/** Tabla de prueba de rendimiento: `SELECT * FROM big_table` (15 columnas; usa "Sin límite" para 10.000 filas). */
export const BIG_TABLE_NAME = 'big_table'
export const BIG_TABLE_ROWS = 4_800_000
export const BIG_TABLE_COLUMNS: ColumnInfo[] = [
  c('id', 'bigint', false, true), c('uuid', 'text'), c('name', 'character varying(200)'), c('email', 'character varying(255)'),
  c('status', 'character varying(20)'), c('amount', 'numeric(12,2)'), c('quantity', 'integer'), c('price', 'numeric(12,2)', true),
  c('is_active', 'boolean'), c('created_at', 'timestamp with time zone'), c('birth_date', 'date', true), c('metadata', 'jsonb'),
  c('notes', 'text', true), c('ip', 'inet'), c('payload', 'bytea', true),
]
