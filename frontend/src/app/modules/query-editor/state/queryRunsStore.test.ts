import { beforeEach, describe, expect, it } from 'vitest'
import type { QueryRun } from '../types/query.types'
import { useQueryRunsStore } from './queryRunsStore'

const run = (tabId: string, status: QueryRun['status'] = 'success'): QueryRun =>
  ({ tabId, runId: `r-${tabId}`, sql: 'select 1', status, startedAt: 0, results: [] }) as unknown as QueryRun

describe('queryRunsStore.prune', () => {
  beforeEach(() => useQueryRunsStore.setState({ runs: {}, history: {} }))

  it('olvida resultados y registro de las pestañas cerradas', () => {
    const s = useQueryRunsStore.getState()
    s.setRun(run('a'))
    s.setRun(run('b', 'running'))
    s.patchRun('b', 'r-b', { status: 'success' })
    expect(Object.keys(useQueryRunsStore.getState().history)).toEqual(['b'])

    useQueryRunsStore.getState().prune(['a'])
    const after = useQueryRunsStore.getState()
    expect(Object.keys(after.runs)).toEqual(['a'])
    expect(after.history).toEqual({})
  })

  it('no cambia el estado si no hay nada que borrar', () => {
    useQueryRunsStore.getState().setRun(run('a'))
    const before = useQueryRunsStore.getState()
    before.prune(['a', 'b'])
    expect(useQueryRunsStore.getState()).toBe(before)
  })
})
