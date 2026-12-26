import { describe, expect, it } from 'vitest'
import { NEW_DEFAULT, NEW_REQUIRED } from '@/app/modules/results'
import type { ColumnEdit, TableEdits } from '../types/editing.types'
import {
  applyChange, applyChangeTo, changeCount, deletedIndex, describeKey, editedRowIndex, editsByRow, failedItem, keyOf, markDeleted, matchesKey, mergeRow,
  newRowCells, pendingChanges, sameValue, setNewValue, toRequest, withoutRow,
} from './rowEdits'

const columns = [
  { name: 'id', dataType: 'integer' },
  { name: 'nombre', dataType: 'text' },
  { name: 'datos', dataType: 'jsonb' },
  { name: 'nota', dataType: 'text' },
]
const rows = [
  [1, 'Ana', { a: 1 }, null],
  [2, 'Luis', null, 'x'],
]

describe('rowEdits', () => {
  it('compara valores por contenido', () => {
    expect(sameValue({ a: [1, 2] }, { a: [1, 2] })).toBe(true)
    expect(sameValue({ a: 1 }, { a: 2 })).toBe(false)
    expect(sameValue([1], { 0: 1 })).toBe(false)
    expect(sameValue(null, undefined)).toBe(false)
  })

  it('reconoce la fila por su clave, no por su posición', () => {
    expect(keyOf(rows[1], columns, ['id'])).toEqual({ id: 2 })
    expect(matchesKey(rows[1], columns, { id: 2 })).toBe(true)
    const edit = applyChange(null, rows[1], columns, ['id'], 'nombre', 'Leo')
    expect(editedRowIndex(edit, rows, columns)).toBe(1)
    expect(editedRowIndex(edit, [rows[0]], columns)).toBe(-1)
  })

  it('volver al valor original quita el cambio; sin cambios no hay edición', () => {
    let edit = applyChange(null, rows[0], columns, ['id'], 'nombre', 'Eva')
    expect(edit).toEqual({ key: { id: 1 }, original: { nombre: 'Ana' }, changes: { nombre: 'Eva' } })
    edit = applyChange(edit, rows[0], columns, ['id'], 'nota', 'hola')
    expect(changeCount(edit ? [edit] : [])).toBe(2)
    // El original se conserva aunque la celda ya muestre el valor nuevo.
    edit = applyChange(edit, ['ignorado'], columns, ['id'], 'nombre', 'Ana')
    expect(edit?.changes).toEqual({ nota: 'hola' })
    expect(applyChange(edit, rows[0], columns, ['id'], 'nota', null)).toBeNull()
  })

  it('distingue NULL de texto vacío y compara JSON como texto', () => {
    expect(applyChange(null, rows[0], columns, ['id'], 'nota', '')?.changes).toEqual({ nota: '' })
    expect(applyChange(null, rows[0], columns, ['id'], 'nota', null)).toBeNull()
    expect(applyChange(null, rows[0], columns, ['id'], 'datos', '{"a":1}')).toBeNull()
    expect(applyChange(null, rows[0], columns, ['id'], 'datos', null)?.original).toEqual({ datos: { a: 1 } })
  })

  it('arma la petición y aplica la fila guardada por nombre de columna', () => {
    const edit = applyChange(null, rows[0], columns, ['id'], 'nombre', 'Eva')!
    expect(toRequest({ database: 'tienda', schema: 'public', table: 'u' }, { updates: [edit], inserts: [], deletes: [] }, true)).toEqual({
      database: 'tienda', schema: 'public', table: 'u', rows: [{ key: { id: 1 }, original: { nombre: 'Ana' }, changes: { nombre: 'Eva' } }], dryRun: true,
    })
    expect(toRequest({ database: '', schema: 'main', table: 'u' }, { updates: [edit], inserts: [], deletes: [] })).not.toHaveProperty('dryRun')
    const merged = mergeRow(rows[0], columns, { columns: [{ name: 'nombre', dataType: 'text' }, { name: 'otra', dataType: 'text' }], row: ['Eva', 'z'] })
    expect(merged).toEqual([1, 'Eva', { a: 1 }, null])
  })

  it('edita varias filas sin guardar y las reconoce por su clave', () => {
    let edits = applyChangeTo([], rows[0], columns, ['id'], 'nombre', 'Eva')
    edits = applyChangeTo(edits, rows[1], columns, ['id'], 'nota', null)
    edits = applyChangeTo(edits, rows[0], columns, ['id'], 'nota', 'hola')
    expect(edits).toHaveLength(2)
    expect(changeCount(edits)).toBe(3)
    // En otro orden de página siguen en su fila.
    const byRow = editsByRow(edits, [rows[1], rows[0]], columns)
    expect(byRow.get(0)?.changes).toEqual({ nota: null })
    expect(byRow.get(1)?.changes).toEqual({ nombre: 'Eva', nota: 'hola' })
    // Fuera de la página: no aparecen, pero siguen pendientes.
    expect(editsByRow(edits, [rows[1]], columns).size).toBe(1)
    // Deshacer el cambio de una fila la quita; descartar una fila deja la otra.
    const back = applyChangeTo(edits, rows[1], columns, ['id'], 'nota', 'x')
    expect(back).toHaveLength(1)
    expect(withoutRow(edits, edits[0])).toEqual([edits[1]])
    expect(describeKey({ id: 5, tipo: 'a' })).toBe('id = 5, tipo = a')
  })

  it('filas nuevas: DEFAULT, NULL u obligatorio en lo que no se rellenó', () => {
    const meta = (name: string, hasDefault: boolean, nullable: boolean): [string, ColumnEdit] => [name, { name, input: 'text', nullable, insertable: true, hasDefault }]
    const edits = new Map([meta('id', true, false), meta('nombre', false, false), meta('datos', false, true), meta('nota', false, true)])
    let added = [{ id: 'n1', values: {} as Record<string, string | null> }]
    expect(newRowCells(added[0], columns, edits)).toEqual([NEW_DEFAULT, NEW_REQUIRED, null, null])
    added = setNewValue(added, 'n1', 'nombre', 'Eva')
    added = setNewValue(added, 'n1', 'nota', null)
    expect(newRowCells(added[0], columns, edits)).toEqual([NEW_DEFAULT, 'Eva', null, null])
    expect(added[0].values).toEqual({ nombre: 'Eva', nota: null })
  })

  it('marca filas para borrar, olvida sus ediciones y arma la petición completa', () => {
    const edit = applyChange(null, rows[0], columns, ['id'], 'nombre', 'Eva')!
    const other = applyChange(null, rows[1], columns, ['id'], 'nota', 'y')!
    let e: TableEdits = { updates: [edit, other], inserts: [{ id: 'n1', values: { nombre: 'Leo' } }], deletes: [] }
    e = markDeleted(e, [rows[0]], columns, ['id'])
    // Marcar dos veces no la duplica.
    e = markDeleted(e, [rows[0]], columns, ['id'])
    expect(e.updates).toEqual([other])
    expect(e.deletes).toEqual([{ key: { id: 1 } }])
    expect(deletedIndex(e, rows[0], columns)).toBe(0)
    expect(deletedIndex(e, rows[1], columns)).toBe(-1)
    expect(pendingChanges(e)).toBe(3)
    expect(toRequest({ database: '', schema: 'main', table: 'u' }, e)).toEqual({
      database: '', schema: 'main', table: 'u', rows: [other], inserts: [{ values: { nombre: 'Leo' } }], deletes: [{ key: { id: 1 } }],
    })
    // El error dice su posición: primero las editadas, luego las nuevas, luego las borradas.
    expect(failedItem(e, 0)).toEqual({ kind: 'update', edit: other })
    expect(failedItem(e, 1)).toEqual({ kind: 'insert', row: e.inserts[0] })
    expect(failedItem(e, 2)).toEqual({ kind: 'delete', del: e.deletes[0] })
    expect(failedItem(e, 3)).toBeNull()
    expect(failedItem(e, undefined)).toBeNull()
  })
})
