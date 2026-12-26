import { registerMock } from '@/app/api/mockRegistry'
import type { TableTarget } from '../types/tree.types'
import { DATABASES, FUNCTIONS, SCHEMAS, detailsOf, findSpec, resolveSchema, summaryOf, tablesOf } from './catalog'
import { buildDdl } from './ddl'
import { getEngine, type DbEngine } from '@/app/modules/connections'

const LATENCY: [number, number] = [150, 400]

type Args = Partial<TableTarget> & { schema?: string; engine?: string }
const a = (args?: object) => (args ?? {}) as Args

function requireSpec(args?: object) {
  const { schema = 'public', table = '' } = a(args)
  const spec = findSpec(schema, table)
  if (!spec) throw new Error(`La tabla "${schema}.${table}" no existe.`)
  return { spec, schema }
}

registerMock('list_databases', () => DATABASES.map((name) => ({ name })), { latency: LATENCY })

registerMock(
  'list_schemas',
  (args) => {
    const { engine, database } = a(args) as Args & { database?: string }
    // El motor decide su esquema por defecto; los de la familia PostgreSQL muestran todos los del ejemplo.
    const schema = engine ? getEngine(engine as DbEngine).defaultSchema({ database: database ?? 'tienda', user: 'app' }) : 'public'
    return (schema === 'public' ? SCHEMAS : [schema || 'main']).map((name) => ({ name }))
  },
  { latency: LATENCY },
)

registerMock('list_tables', (args) => {
  const schema = a(args).schema ?? 'public'
  return tablesOf(schema).map((t) => summaryOf(t, schema))
}, { latency: LATENCY })

registerMock('list_columns', (args) => requireSpec(args).spec.columns, { latency: LATENCY })

registerMock('list_functions', (args) => {
  const schema = a(args).schema ?? 'public'
  return FUNCTIONS.filter((f) => f.schema === resolveSchema(schema)).map((f) => ({ ...f, schema }))
}, { latency: LATENCY })

registerMock('get_table_details', (args) => {
  const { spec, schema } = requireSpec(args)
  return detailsOf(spec, schema)
}, { latency: LATENCY })

registerMock('get_table_ddl', (args) => buildDdl(requireSpec(args).spec), { latency: LATENCY })
