import { expect, it } from 'vitest'
import { parseTableRefs, qualifierBefore, singleTable } from './tableRefs'

it('lee tablas y alias, también con comillas', () => {
  expect(parseTableRefs('select * from orders o join "Año fiscal" as f on 1=1')).toEqual([{ ref: 'orders', alias: 'o' }, { ref: 'Año fiscal', alias: 'f' }])
  expect(parseTableRefs('select * from [dbo].[User] where x = \'from nada\'')).toEqual([{ ref: 'dbo.User', alias: undefined }])
  expect(parseTableRefs('select * from `order` limit 5')).toEqual([{ ref: 'order', alias: undefined }])
  expect(qualifierBefore('select "Año fiscal".to')).toBe('Año fiscal')
  expect(qualifierBefore('select o.')).toBe('o')
  expect(qualifierBefore('select o')).toBeUndefined()
})

it('solo da la tabla si es la única fuente', () => {
  expect(singleTable('SELECT * FROM public."User" WHERE id = 1')).toBe('public.User')
  expect(singleTable('select a from pedidos p order by 1')).toBe('pedidos')
  expect(singleTable('select p.id ida, c.id idb from pedidos p join clientes c on 1=1')).toBeUndefined()
  expect(singleTable('select * from a, b')).toBeUndefined()
  expect(singleTable('select * from a x, b')).toBeUndefined()
  expect(singleTable('select 1 union select 2 from a')).toBeUndefined()
  expect(singleTable('select * from (select 1) t')).toBeUndefined()
  expect(singleTable('with x as (select * from a) select * from x')).toBeUndefined()
  expect(singleTable('select * from generate_series(1, 3)')).toBeUndefined()
  expect(singleTable('select 1')).toBeUndefined()
})
