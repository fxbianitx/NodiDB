import type { TableSpec } from '../types/catalog.types'
import type {
  FunctionSummary,
  IndexInfo,
  RelationInfo,
  TableDetails,
  TableSummary,
} from '../types/explorer.types'
import { OTHER_TABLES } from './tables.other'
import { PUBLIC_TABLES } from './tables.public'
import { CLINICA_TABLES } from './tables.clinica'
import { ESCUELA_TABLES } from './tables.escuela'
import { LOGISTICA_TABLES } from './tables.logistica'
import { CONSULTORA_TABLES } from './tables.consultora'

export const DATABASES = ['tienda', 'analytics']
/** clinica, escuela, logistica y consultora: esquemas en español más complejos para probar el diagrama ER. */
export const SCHEMAS = ['public', 'audit', 'reporting', 'clinica', 'escuela', 'logistica', 'consultora']

const ALL: TableSpec[] = [...PUBLIC_TABLES, ...OTHER_TABLES, ...CLINICA_TABLES, ...ESCUELA_TABLES, ...LOGISTICA_TABLES, ...CONSULTORA_TABLES]

export const FUNCTIONS: FunctionSummary[] = [
  { schema: 'public', name: 'calc_order_total', returnType: 'numeric', arguments: 'p_order_id bigint' },
]

/** Esquemas desconocidos (dbo, main, nombre de base MySQL…) usan el conjunto "public". */
export const resolveSchema = (schema: string): string => (SCHEMAS.includes(schema) ? schema : 'public')

export const findSpec = (schema: string, table: string): TableSpec | undefined =>
  ALL.find((t) => t.schema === resolveSchema(schema) && t.name === table)

export const summaryOf = (t: TableSpec, schemaLabel: string = t.schema): TableSummary => ({
  schema: schemaLabel,
  name: t.name,
  kind: t.kind,
  estimatedRows: t.rows,
  sizeBytes: t.size,
  comment: t.comment,
})

export const tablesOf = (schema: string): TableSpec[] => ALL.filter((t) => t.schema === resolveSchema(schema))

export function indexesOf(t: TableSpec): IndexInfo[] {
  if (t.kind === 'view') return []
  const pk = t.columns.filter((c) => c.isPrimaryKey).map((c) => c.name)
  const indexes: IndexInfo[] = []
  if (pk.length) indexes.push({ name: `${t.name}_pkey`, columns: pk, isUnique: true, isPrimary: true, method: 'btree' })
  for (const u of t.uniques ?? [])
    indexes.push({ name: `${t.name}_${u.join('_')}_key`, columns: u, isUnique: true, isPrimary: false, method: 'btree' })
  for (const c of t.columns.filter((x) => x.foreignKey))
    indexes.push({ name: `idx_${t.name}_${c.name}`, columns: [c.name], isUnique: false, isPrimary: false, method: 'btree' })
  for (const e of t.extraIndexes ?? [])
    indexes.push({ name: e.name, columns: e.columns, isUnique: false, isPrimary: false, method: e.method ?? 'btree' })
  return indexes
}

const relation = (t: TableSpec, c: TableSpec['columns'][number]): RelationInfo => ({
  fromTable: `${t.schema}.${t.name}`,
  fromColumn: c.name,
  toTable: `${c.foreignKey!.schema}.${c.foreignKey!.table}`,
  toColumn: c.foreignKey!.column,
  constraintName: `${t.name}_${c.name}_fkey`,
})

export const relationsOut = (t: TableSpec): RelationInfo[] =>
  t.columns.filter((c) => c.foreignKey).map((c) => relation(t, c))

export const relationsIn = (t: TableSpec): RelationInfo[] =>
  ALL.flatMap((o) =>
    o.columns
      .filter((c) => c.foreignKey?.schema === t.schema && c.foreignKey.table === t.name)
      .map((c) => relation(o, c)),
  )

export const detailsOf = (t: TableSpec, schemaLabel: string): TableDetails => ({
  summary: summaryOf(t, schemaLabel),
  columns: t.columns,
  indexes: indexesOf(t),
  relationsOut: relationsOut(t),
  relationsIn: relationsIn(t),
})
