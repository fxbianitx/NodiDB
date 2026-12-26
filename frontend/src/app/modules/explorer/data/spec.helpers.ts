import type { ColumnInfo, ForeignKeyRef } from '../types/explorer.types'

interface ColOpts {
  null?: boolean
  def?: string
  pk?: boolean
  fk?: string
  cm?: string
}

const parseFk = (ref: string): ForeignKeyRef => {
  const parts = ref.split('.')
  return parts.length === 2
    ? { schema: 'public', table: parts[0], column: parts[1] }
    : { schema: parts[0], table: parts[1], column: parts[2] }
}

export const col = (name: string, dataType: string, o: ColOpts = {}): ColumnInfo => ({
  name,
  dataType,
  nullable: o.null ?? false,
  defaultValue: o.def,
  isPrimaryKey: o.pk ?? false,
  foreignKey: o.fk ? parseFk(o.fk) : undefined,
  comment: o.cm,
})

/** Clave primaria con secuencia (serial/bigserial). */
export const idCol = (table: string, type: 'bigint' | 'integer' = 'bigint'): ColumnInfo =>
  col('id', type, { pk: true, def: `nextval('${table}_id_seq'::regclass)` })

export const createdAt = (): ColumnInfo => col('created_at', 'timestamp with time zone', { def: 'now()' })
