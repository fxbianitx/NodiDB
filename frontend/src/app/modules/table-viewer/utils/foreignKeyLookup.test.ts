import { describe, expect, it } from 'vitest'
import { labelColumn, mergeOptions } from './foreignKeyLookup'

describe('valores de una clave foránea', () => {
  it('elige la columna que describe la fila', () => {
    const cols = [
      { name: 'id', dataType: 'integer' },
      { name: 'codigo_postal', dataType: 'varchar(10)' },
      { name: 'nombre', dataType: 'text' },
    ]
    expect(labelColumn(cols, 'id')).toBe('nombre')
    expect(labelColumn(cols.slice(0, 2), 'id')).toBe('codigo_postal')
    expect(labelColumn([{ name: 'id', dataType: 'integer' }], 'id')).toBeNull()
    // La propia clave no sirve de descripción.
    expect(labelColumn([{ name: 'name', dataType: 'text' }], 'name')).toBeNull()
  })

  it('une las búsquedas sin repetir valores y con límite', () => {
    const a = [{ value: '1', label: 'Ana' }, { value: '2', label: 'Luis' }]
    const b = [{ value: '2', label: 'Luis' }, { value: '7', label: 'Analía' }]
    expect(mergeOptions([a, b]).map((o) => o.value)).toEqual(['1', '2', '7'])
    expect(mergeOptions([a, b], 2)).toHaveLength(2)
  })
})
