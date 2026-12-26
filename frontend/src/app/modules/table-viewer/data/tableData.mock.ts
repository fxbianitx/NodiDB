import { getMock, registerMock } from '@/app/api/mockRegistry'
import { generateRows } from '@/app/api/mockRows'
import type { ColumnInfo, TableSummary } from '@/app/modules/explorer'
import type { QueryResult } from '@/app/modules/query-editor'
import type { CountRowsRequest, RowTotal, TableDataRequest, TableDataResponse } from '../types/table-viewer.types'
import { buildSelectSql } from '../utils/buildSelectSql'
import { matchesFilter, parseRawWhere } from './filterEngine'

/** Filas "reales" que el mock puede filtrar/ordenar en memoria. */
const UNIVERSE = 20_000

const compare = (a: unknown, b: unknown): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true })
}

/** Filas que cumplen los filtros, y cuántas son. */
async function matching(req: Pick<TableDataRequest, 'schema' | 'table' | 'filters' | 'rawWhere'>) {
  const columns = (await getMock('list_columns')?.({ schema: req.schema, table: req.table })) as ColumnInfo[]
  const tables = (await getMock('list_tables')?.({ schema: req.schema })) as TableSummary[]
  const estimated = tables.find((t) => t.name === req.table)?.estimatedRows ?? 0
  const filters = req.rawWhere?.trim() ? parseRawWhere(req.rawWhere) : req.filters
  for (const f of filters) if (!columns.some((c) => c.name === f.column)) throw new Error(`column "${f.column}" does not exist`)
  const all = () =>
    generateRows(columns, Math.min(estimated, UNIVERSE)).filter((r) => filters.every((f) => matchesFilter(r[columns.findIndex((c) => c.name === f.column)], f, columns.find((c) => c.name === f.column)!.dataType)))
  return { columns, estimated, filters, all }
}

registerMock(
  'count_table_rows',
  async (args) => {
    const { estimated, filters, all } = await matching(args as CountRowsRequest)
    return (filters.length ? { rows: all().length, kind: 'exact' } : { rows: estimated, kind: 'estimate' }) satisfies RowTotal
  },
  { latency: [300, 900] },
)

registerMock(
  'get_table_data',
  async (args) => {
    const req = args as TableDataRequest
    const { columns, estimated, filters, all: matches } = await matching(req)
    const started = Date.now()
    const sortIdx = req.orderBy ? columns.findIndex((c) => c.name === req.orderBy!.column) : -1
    if (req.orderBy && sortIdx < 0) throw new Error(`column "${req.orderBy.column}" does not exist`)

    let rows: unknown[][]
    if (filters.length === 0 && sortIdx < 0) {
      // Sin filtros ni orden: se genera solo la página pedida (paginación sobre toda la tabla).
      rows = generateRows(columns, Math.max(0, Math.min(req.limit, estimated - req.offset)), req.offset)
    } else {
      let all = matches()
      if (sortIdx >= 0) {
        const dir = req.orderBy!.direction === 'desc' ? -1 : 1
        all = [...all].sort((a, b) => dir * compare(a[sortIdx], b[sortIdx]))
      }
      rows = all.slice(req.offset, req.offset + req.limit)
    }

    const sql = buildSelectSql({ ...req }, (c) => columns.find((x) => x.name === c)?.dataType)
    const result: QueryResult = {
      columns: columns.map((c) => ({ name: c.name, dataType: c.dataType })),
      rows,
      rowsAffected: null,
      durationMs: Math.max(3, Date.now() - started),
      truncated: false,
      statement: sql,
    }
    return { result } satisfies TableDataResponse
  },
  { latency: [150, 400] },
)
