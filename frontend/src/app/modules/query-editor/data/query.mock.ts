import { getMock, registerMock } from '@/app/api/mockRegistry'
import type { ColumnInfo, TableSummary } from '@/app/modules/explorer'
import { UNLIMITED_ROW_CAP } from '@/app/modules/settings'
import { SIMULATED_SLOW_MS } from '../constants/query.constants'
import type { QueryResult } from '../types/query.types'
import { splitStatements } from '../utils/sqlScan'
import { BIG_TABLE_COLUMNS, BIG_TABLE_NAME, BIG_TABLE_ROWS } from './bigTable'
import { MockQueryError } from './MockQueryError'
import { generateRows } from '@/app/api/mockRows'

const cancelled = new Set<string>()
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

async function sleepCancellable(runId: string) {
  for (let t = 0; t < SIMULATED_SLOW_MS; t += 100) {
    if (cancelled.has(runId)) {
      cancelled.delete(runId)
      throw new MockQueryError('canceling statement due to user request', '57014')
    }
    await wait(100)
  }
}

const result = (statement: string, partial: Partial<QueryResult>): QueryResult => ({
  columns: [], rows: [], rowsAffected: null, durationMs: rand(4, 240), truncated: false, statement, ...partial,
})

/** Columnas y filas estimadas de la tabla (vía los mocks del explorer, no importando su código). */
async function lookupTable(schema: string, table: string) {
  if (table === BIG_TABLE_NAME) return { columns: BIG_TABLE_COLUMNS, estimated: BIG_TABLE_ROWS }
  const args = { schema, table }
  const columns = (await getMock('list_columns')?.(args)) as ColumnInfo[] | undefined
  const tables = (await getMock('list_tables')?.({ schema })) as TableSummary[] | undefined
  return { columns, estimated: tables?.find((t) => t.name === table)?.estimatedRows ?? 0 }
}

function selectedColumns(all: ColumnInfo[], list: string): ColumnInfo[] {
  if (list.trim() === '*') return all
  const wanted = list.split(',').map((s) => s.trim().split(/\s+as\s+/i)[0].split('.').pop()!.replace(/"/g, ''))
  const picked = wanted.map((n) => all.find((c) => c.name === n)).filter((c): c is ColumnInfo => Boolean(c))
  return picked.length === wanted.length ? picked : all
}

async function runSelect(stmt: string, limit: number | null, offset: number): Promise<QueryResult> {
  if (/^\s*explain/i.test(stmt)) {
    const plan = ['Seq Scan on orders  (cost=0.00..1834.00 rows=100 width=64)', '  Filter: (status = \'paid\'::text)']
    return result(stmt, { columns: [{ name: 'QUERY PLAN', dataType: 'text' }], rows: plan.map((l) => [l]) })
  }
  const from = /\bfrom\s+"?(\w+)"?(?:\."?(\w+)"?)?/i.exec(stmt)
  const select = /^\s*select\s+(?:distinct\s+)?([\s\S]*?)\s+from\b/i.exec(stmt)
  if (!from || !select) {
    const exprs = (/^\s*select\s+([\s\S]*)$/i.exec(stmt)?.[1] ?? '1').split(',')
    const columns = exprs.map((e, i) => ({ name: e.split(/\s+as\s+/i).pop()!.trim() || `col${i}`, dataType: 'text' }))
    return result(stmt, { columns, rows: [exprs.map((e) => (/^\s*\d+\s*$/.test(e) ? Number(e) : e.replace(/['"]/g, '').trim()))] })
  }
  const [schema, table] = from[2] ? [from[1], from[2]] : ['public', from[1]]
  const { columns, estimated } = await lookupTable(schema, table)
  if (!columns) {
    const before = stmt.slice(0, from.index + from[0].length - from[0].replace(/^\s*from\s+/i, '').length)
    const line = before.split('\n').length
    const position = before.length - before.lastIndexOf('\n')
    throw new MockQueryError(`relation "${from[2] ? `${schema}.${table}` : table}" does not exist`, '42P01', line, position)
  }
  if (/^\s*count\(\*\)/i.test(select[1]))
    return result(stmt, { columns: [{ name: 'count', dataType: 'bigint' }], rows: [[estimated]] })

  const sqlLimit = Number(/\blimit\s+(\d+)/i.exec(stmt)?.[1] ?? NaN)
  const cap = Math.min(limit ?? UNLIMITED_ROW_CAP, Number.isNaN(sqlLimit) ? Infinity : sqlLimit)
  const count = Math.max(0, Math.min(cap, estimated - offset))
  const cols = selectedColumns(columns, select[1])
  return result(stmt, {
    columns: cols.map((c) => ({ name: c.name, dataType: c.dataType })),
    rows: generateRows(cols, count, offset),
    truncated: Number.isNaN(sqlLimit) && offset + count < estimated,
  })
}

async function runStatement(stmt: string, limit: number | null, offset: number): Promise<QueryResult> {
  if (/^\s*(select|with|explain|show|values)\b/i.test(stmt)) return runSelect(stmt, limit, offset)
  if (/^\s*(insert|update|delete)\b/i.test(stmt)) return result(stmt, { rowsAffected: rand(1, 250) })
  return result(stmt, { rowsAffected: 0 })
}

registerMock(
  'run_query',
  async (args) => {
    const { runId, sql, limit, offset = 0 } = args as { runId: string; sql: string; limit: number | null; offset?: number }
    if (/pg_sleep|waitfor/i.test(sql)) await sleepCancellable(runId)
    if (/\berror\b/i.test(sql)) throw new MockQueryError('relation "x" does not exist', '42P01', 1, 15)
    const results: QueryResult[] = []
    for (const s of splitStatements(sql)) results.push(await runStatement(s.text, limit, offset))
    return { runId, results }
  },
  { latency: [100, 300] },
)

registerMock('cancel_query', (args) => {
  cancelled.add((args as { runId: string }).runId)
  return null
}, { latency: [50, 120] })

// En el navegador no hay plan real: sin estimación, nunca avisa de consulta pesada.
registerMock('estimate_query', () => null, { latency: [30, 80] })
