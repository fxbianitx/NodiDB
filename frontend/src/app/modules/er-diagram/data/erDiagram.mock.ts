import { getMock, registerMock } from '@/app/api/mockRegistry'
import type { TableDetails, TableSummary } from '@/app/modules/explorer'
import { LAYOUT_STORAGE_PREFIX } from '../constants/er.constants'
import type { ErPositions, ErRelation, ErTable, SchemaGraph } from '../types/er.types'

interface SchemaArgs {
  connectionId: string
  database: string
  schema: string
}

/** Llama a otro mock por el registro (nunca importando código de otro módulo). */
async function call<T>(command: string, args: object): Promise<T> {
  const handler = getMock(command)
  if (!handler) throw new Error(`No hay mock registrado para "${command}"`)
  return (await handler(args)) as T
}

const tableName = (qualified: string) => qualified.split('.').pop() ?? qualified

/** Une list_tables + get_table_details en el grafo del esquema; descarta relaciones hacia otros esquemas. */
async function schemaGraph(args: SchemaArgs): Promise<SchemaGraph> {
  const summaries = await call<TableSummary[]>('list_tables', args)
  const details = await Promise.all(
    summaries.map((s) => call<TableDetails>('get_table_details', { ...args, table: s.name })),
  )
  const names = new Set(summaries.map((s) => s.name))
  const id = (name: string) => `${args.schema}.${name}`

  const tables: ErTable[] = details.map((d) => ({
    id: id(d.summary.name),
    schema: args.schema,
    name: d.summary.name,
    kind: d.summary.kind,
    estimatedRows: d.summary.estimatedRows,
    columns: d.columns.map((c) => ({
      name: c.name,
      dataType: c.dataType,
      nullable: c.nullable,
      isPrimaryKey: c.isPrimaryKey,
      isForeignKey: Boolean(c.foreignKey),
    })),
  }))

  const relations: ErRelation[] = details.flatMap((d) =>
    d.relationsOut
      .filter((r) => names.has(tableName(r.toTable)))
      .map((r) => ({
        id: `${r.constraintName}:${d.summary.name}.${r.fromColumn}`,
        constraintName: r.constraintName,
        fromTable: id(d.summary.name),
        fromColumn: r.fromColumn,
        toTable: id(tableName(r.toTable)),
        toColumn: r.toColumn,
        columns: [{ from: r.fromColumn, to: r.toColumn }],
        nullable: d.columns.find((c) => c.name === r.fromColumn)?.nullable ?? false,
        // 1 a 1 si un índice único (o la PK) cubre exactamente la columna FK.
        unique: d.indexes.some((i) => i.isUnique && i.columns.length === 1 && i.columns[0] === r.fromColumn),
      })),
  )
  return { tables, relations }
}

registerMock('get_schema_relations', (args) => schemaGraph(args as SchemaArgs), { latency: [250, 500] })

/* Posiciones manuales del diagrama: almacenamiento local (mañana, el SQLite local de la app). */
const key = ({ connectionId, database, schema }: SchemaArgs) =>
  `${LAYOUT_STORAGE_PREFIX}:${connectionId}:${database}:${schema}`

const FAST: [number, number] = [5, 30]

registerMock('get_er_layout', (args) => {
  try {
    const raw = localStorage.getItem(key(args as SchemaArgs))
    return raw ? (JSON.parse(raw) as ErPositions) : null
  } catch {
    return null
  }
}, { latency: FAST })

registerMock('save_er_layout', (args) => {
  const { positions, ...target } = args as SchemaArgs & { positions: ErPositions | null }
  if (positions) localStorage.setItem(key(target), JSON.stringify(positions))
  else localStorage.removeItem(key(target))
  return null
}, { latency: FAST })
