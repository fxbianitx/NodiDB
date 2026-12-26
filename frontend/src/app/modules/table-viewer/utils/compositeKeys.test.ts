import { expect, it } from 'vitest'
import { mergeCompositeKeys } from './compositeKeys'

const r = (constraintName: string, fromColumn: string) => ({ constraintName, fromTable: 's.lineas', fromColumn, toTable: 's.pedidos', toColumn: fromColumn })

it('junta las columnas de una misma clave foránea', () => {
  expect(mergeCompositeKeys([r('fk', 'anio'), r('otra', 'x'), r('fk', 'numero')]).map((k) => k.fromColumn)).toEqual(['(anio, numero)', 'x'])
})
