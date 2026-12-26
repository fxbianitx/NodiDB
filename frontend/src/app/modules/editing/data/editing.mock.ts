import { getMock, registerMock } from '@/app/api/mockRegistry'
import type { ColumnInfo } from '@/app/modules/explorer'
import { getConnectionById } from '@/app/modules/connections'
import type { ColumnEdit, ConnectionAccess, InputKind, TableAccess, UpdateRowsRequest, UpdateRowsResult } from '../types/editing.types'

// Datos de ejemplo (navegador): misma lógica que el backend, sin base de datos detrás.

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`
const literal = (v: unknown) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`)

const connectionAccess = (connectionId: string): ConnectionAccess =>
  getConnectionById(connectionId)?.readOnly ? { writable: false, reason: 'read_only_setting', user: 'dev' } : { writable: true, user: 'dev' }

registerMock('get_connection_access', (args) => connectionAccess((args as { connectionId: string }).connectionId))

registerMock('get_table_access', async (args) => {
  const a = args as { connectionId: string; schema: string; table: string }
  const conn = connectionAccess(a.connectionId)
  const columns = ((await getMock('list_columns')?.({ schema: a.schema, table: a.table })) ?? []) as ColumnInfo[]
  const keyColumns = columns.filter((c) => c.isPrimaryKey).map((c) => c.name)
  const reason = !conn.writable ? conn.reason : keyColumns.length ? undefined : 'no_primary_key'
  const binary = (t: string) => /bytea|blob|binary/i.test(t)
  const edits: ColumnEdit[] = columns.map((c) => ({
    name: c.name,
    nullable: c.nullable,
    insertable: !binary(c.dataType),
    hasDefault: c.defaultValue != null,
    ...inputOf(c.name, c.dataType),
  }))
  return {
    editable: !reason,
    reason,
    keyColumns,
    readOnlyColumns: columns.filter((c) => binary(c.dataType)).map((c) => c.name),
    columns: edits,
    canInsert: !reason,
    canDelete: !reason,
  } satisfies TableAccess
})

/** Editor por tipo, como el backend (y un «status» con opciones para probar el selector). */
function inputOf(name: string, dataType: string): { input: InputKind; options?: string[] } {
  const t = dataType.toLowerCase()
  if (/^status$|^estado$/i.test(name)) return { input: 'enum', options: ['active', 'inactive', 'pending'] }
  if (t.includes('json')) return { input: 'json' }
  if (t.startsWith('timestamp with time zone') || t === 'timestamptz') return { input: 'date_time_tz' }
  if (t.startsWith('timestamp') || t.startsWith('datetime')) return { input: 'date_time' }
  if (t === 'date') return { input: 'date' }
  if (t.startsWith('time') && !t.includes('with time zone')) return { input: 'time' }
  if (t === 'boolean' || t === 'bool') return { input: 'boolean', options: ['true', 'false'] }
  if (/^(smallint|integer|int|bigint|numeric|decimal|real|double precision|float\d?|serial|bigserial)/.test(t)) return { input: 'number' }
  return { input: 'text' }
}

registerMock('update_rows', async (args) => {
  const { connectionId, request: r } = args as { connectionId: string; request: UpdateRowsRequest }
  if (!connectionAccess(connectionId).writable) throw Object.assign(new Error('La conexión está en modo solo lectura.'), { code: 'READ_ONLY' })
  const table = `${quote(r.schema)}.${quote(r.table)}`
  const where = (key: Record<string, unknown>) => Object.entries(key).map(([c, v]) => `${quote(c)} = ${literal(v)}`).join(' AND ')
  const statements = [
    ...(r.deletes ?? []).map((d) => `DELETE FROM ${table}\nWHERE ${where(d.key)};`),
    ...r.rows.map((row) => {
      const set = Object.entries(row.changes).map(([c, v]) => `${quote(c)} = ${literal(v)}`)
      return `UPDATE ${table}\nSET ${set.join(',\n    ')}\nWHERE ${where(row.key)};`
    }),
    ...(r.inserts ?? []).map((n) => {
      const cols = Object.keys(n.values)
      return cols.length
        ? `INSERT INTO ${table} (${cols.map(quote).join(', ')})\nVALUES (${cols.map((c) => literal(n.values[c])).join(', ')});`
        : `INSERT INTO ${table} DEFAULT VALUES;`
    }),
  ]
  const inserted = r.inserts?.length ?? 0
  const deleted = r.deletes?.length ?? 0
  if (r.dryRun) return { statements, rows: [], inserted: 0, deleted: 0, durationMs: 0 } satisfies UpdateRowsResult
  const columns = ((await getMock('list_columns')?.({ schema: r.schema, table: r.table })) ?? []) as ColumnInfo[]
  // Sin filas reales: devuelve cada fila con lo cambiado y lo conocido (clave y originales); el resto, sin tocar.
  const rows = r.rows.map((row) => {
    const known: Record<string, unknown> = { ...row.key, ...row.original, ...row.changes }
    const cols = columns.filter((c) => c.name in known)
    return { columns: cols.map((c) => ({ name: c.name, dataType: c.dataType })), row: cols.map((c) => known[c.name]) }
  })
  return { statements, rows, inserted, deleted, durationMs: 4 } satisfies UpdateRowsResult
}, { latency: [200, 400] })
