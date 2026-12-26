import { beforeEach, describe, expect, it } from 'vitest'
import { editsOf, hasUnsaved, pendingRows, useRowEditsStore } from './rowEditsStore'

const edit = (id: number) => ({ key: { id }, original: { name: 'a' }, changes: { name: 'b' } })

describe('cambios sin guardar por tabla', () => {
  beforeEach(() => useRowEditsStore.setState({ tables: {} }))

  it('guarda filas editadas, nuevas y borradas por tabla y borra la tabla al quedar vacía', () => {
    const { set } = useRowEditsStore.getState()
    set('t1', { updates: [edit(1), edit(2)] })
    set('t1', { inserts: [{ id: 'n1', values: {} }] })
    set('t2', { deletes: [{ key: { id: 9 } }] })
    expect(pendingRows(editsOf(useRowEditsStore.getState(), 't1'))).toBe(3)
    expect(hasUnsaved()).toBe(true)
    expect(hasUnsaved(['t2'])).toBe(true)
    expect(hasUnsaved(['otra'])).toBe(false)
    set('t1', { updates: [] })
    expect(editsOf(useRowEditsStore.getState(), 't1').inserts).toHaveLength(1)
    set('t1', { inserts: [] })
    set('t2', { deletes: [] })
    expect(useRowEditsStore.getState().tables).toEqual({})
    expect(hasUnsaved()).toBe(false)
  })

  it('devuelve siempre el mismo objeto vacío (no provoca renders de más)', () => {
    const s = useRowEditsStore.getState()
    expect(editsOf(s, 'x')).toBe(editsOf(s, 'y'))
  })
})
