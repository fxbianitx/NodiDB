import { expect, it } from 'vitest'
import { quoteName, quotePath } from './sqlName'

it('pone comillas solo a los nombres que las necesitan, con las de cada motor', () => {
  expect(quoteName('clientes', 'postgres')).toBe('clientes')
  expect(quoteName('User', 'postgres')).toBe('"User"')
  expect(quoteName('Año fiscal', 'mysql')).toBe('`Año fiscal`')
  expect(quoteName('User', 'mysql')).toBe('`User`')
  expect(quoteName('Clientes', 'mysql')).toBe('Clientes')
  expect(quoteName('raro]x', 'mssql')).toBe('[raro]]x]')
  expect(quoteName('di"jo', 'sqlite')).toBe('"di""jo"')
  expect(quoteName('order')).toBe('"order"')
  expect(quoteName('CLIENTES', 'firebird')).toBe('CLIENTES')
  expect(quoteName('clientes', 'firebird')).toBe('"clientes"')
  expect(quotePath(['public', 'Año fiscal'], 'postgres')).toBe('public."Año fiscal"')
  expect(quotePath(['', 'T'], 'sqlite')).toBe('T')
})
