import { quotePath } from '@/app/utils/sqlName'
import { getEngine } from '../engines'
import { getConnectionById } from '../state/connectionsStore'

/** Esquema por defecto de una conexión guardada (public, main, dbo…); lo decide su motor. */
export function defaultSchemaOf(connectionId: string | null | undefined): string | undefined {
  const c = connectionId ? getConnectionById(connectionId) : undefined
  return c ? getEngine(c.engine).defaultSchema({ database: c.database, user: c.user ?? '' }) : undefined
}

/** «Consulta SELECT» de una tabla con la sintaxis de su motor (LIMIT, TOP…). */
export function previewSqlOf(connectionId: string | null | undefined, schema: string, table: string): string {
  const c = connectionId ? getConnectionById(connectionId) : undefined
  const custom = c ? getEngine(c.engine).previewSql : undefined
  return custom ? custom(schema, table) : `SELECT * FROM ${quotePath([schema, table], c?.engine)} LIMIT 100;`
}
