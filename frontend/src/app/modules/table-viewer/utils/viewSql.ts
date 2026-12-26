import type { TableSubTab } from '../types/table-viewer.types'
import type { Introspection } from '@/app/modules/connections'

interface Input {
  subTab: TableSubTab
  schema: string
  table: string
  dataSql: string
  ddl: string | null
  /** «Consulta SELECT» de la tabla, por si aún no hay DDL. */
  previewSql: string
  /** Consultas de catálogo del motor; si no las tiene, se abre el DDL o un SELECT. */
  introspection?: Introspection
}

/** SQL de la vista actual, para "Abrir en consulta". */
export function sqlForView({ subTab, schema, table, dataSql, ddl, previewSql, introspection }: Input): string {
  if (subTab === 'data') return dataSql
  if (subTab === 'structure' && introspection) return introspection.structureSql(schema, table)
  if (subTab === 'relations' && introspection) return introspection.relationsSql(schema, table)
  return ddl ?? previewSql
}

/** "public.customers" → { schema, table }. */
export function parseQualifiedName(name: string, fallbackSchema = 'public'): { schema: string; table: string } {
  const parts = name.split('.')
  return parts.length > 1 ? { schema: parts[0], table: parts[1] } : { schema: fallbackSchema, table: parts[0] }
}
