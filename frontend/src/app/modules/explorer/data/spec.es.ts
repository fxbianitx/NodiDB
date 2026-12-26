import type { TableSpec } from '../types/catalog.types'
import { col } from './spec.helpers'

/**
 * Ayudas para los esquemas de prueba en español (clinica, escuela, logistica):
 * definen tablas en una línea y FKs dentro del mismo esquema.
 */
export function esquema(schema: string) {
  const tabla = (name: string, rows: number, comment: string, columns: TableSpec['columns'], extra: Partial<TableSpec> = {}): TableSpec => ({
    schema, name, kind: 'table', rows, size: Math.max(16_384, rows * 180), comment, columns, ...extra,
  })
  const id = (t: string) => col('id', 'integer', { pk: true, def: `nextval('${schema}.${t}_id_seq'::regclass)` })
  /** FK a `${tabla}.id` del mismo esquema. */
  const fk = (name: string, table: string, opcional = false) => col(name, 'integer', { fk: `${schema}.${table}.id`, null: opcional })
  return { tabla, id, fk }
}

export const texto = (name: string, len = 120, opcional = false) => col(name, `character varying(${len})`, { null: opcional })
export const fecha = (name: string, opcional = false) => col(name, 'date', { null: opcional })
export const momento = (name: string, opcional = false) => col(name, 'timestamp with time zone', { null: opcional, def: opcional ? undefined : 'now()' })
export const dinero = (name: string) => col(name, 'numeric(12,2)')
export const entero = (name: string, opcional = false) => col(name, 'integer', { null: opcional })
export const booleano = (name: string, def = 'false') => col(name, 'boolean', { def })
export const estado = (def: string) => col('estado', 'character varying(20)', { def: `'${def}'::character varying` })
