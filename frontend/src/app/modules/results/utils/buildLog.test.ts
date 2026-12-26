import { describe, expect, it } from 'vitest'
import type { RunLogEntry } from '@/app/modules/query-editor'
import { buildLog } from './buildLog'

const notice = { engine: 'postgres', severity: 'notice' as const, code: '00000', message: 'hola' }

describe('buildLog', () => {
  it('pone los avisos de cada sentencia después de su resumen', () => {
    const entry: RunLogEntry = {
      runId: 'r1', sql: 'do $$ begin raise notice $m$hola$m$; end $$', status: 'success', startedAt: 0,
      results: [{ statement: 'do …', rowCount: 0, hasColumns: false, rowsAffected: 0, durationMs: 1, messages: [notice] }],
    }
    const lines = buildLog([entry])
    expect(lines.map((l) => l.tone)).toEqual(['ok', 'muted'])
    expect(lines[1].message).toEqual(notice)
  })

  it('en un error muestra antes los avisos previos y el mensaje estándar con su posición', () => {
    const db = { engine: 'postgres', severity: 'error' as const, code: '42P01', message: 'no existe' }
    const entry: RunLogEntry = {
      runId: 'r2', sql: 'select * from x', status: 'error', startedAt: 0, results: [],
      error: { message: 'no existe', line: 1, position: 15, db, notices: [notice] },
    }
    const lines = buildLog([entry])
    expect(lines.map((l) => l.tone)).toEqual(['muted', 'error'])
    expect(lines[1].message).toBe(db)
    expect(lines[1].location).toEqual({ line: 1, column: 15 })
  })

  it('las canceladas no llevan mensaje', () => {
    const lines = buildLog([{ runId: 'r3', sql: 'select 1', status: 'cancelled', startedAt: 0, results: [] }])
    expect(lines).toHaveLength(1)
    expect(lines[0].message).toBeUndefined()
  })
})
