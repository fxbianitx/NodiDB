import { beforeEach, describe, expect, it } from 'vitest'
import { useRowEditsStore } from '@/app/modules/editing'
import { tableViewKey } from '../state/tableViewStore'
import { discardUnsaved, unsavedRows } from './unsavedEdits'

const payload = { connectionId: 'c1', database: 'tienda', schema: 'public', table: 'users', view: 'data' }

describe('filas sin guardar de una pestaña de tabla', () => {
  beforeEach(() => useRowEditsStore.setState({ tables: {} }))

  it('las cuenta por la tabla de la pestaña y las descarta', () => {
    useRowEditsStore.getState().set(tableViewKey(payload), { updates: [{ key: { id: 1 }, original: {}, changes: { a: '1' } }], inserts: [{ id: 'n', values: {} }] })
    expect(unsavedRows(payload)).toBe(2)
    expect(unsavedRows({ ...payload, table: 'otra' })).toBe(0)
    expect(unsavedRows(undefined)).toBe(0)
    discardUnsaved(payload)
    expect(unsavedRows(payload)).toBe(0)
  })
})
