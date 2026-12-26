import { describe, expect, it } from 'vitest'
import { parseQualifiedName, sqlForView } from './viewSql'

const introspection = {
  structureSql: (s: string, t: string) => `-- estructura ${s}.${t}`,
  relationsSql: (s: string, t: string) => `-- relaciones ${s}.${t}`,
}
const base = { schema: 'public', table: 'clientes', dataSql: 'SELECT 1', ddl: null, previewSql: 'SELECT * FROM clientes' }

describe('sqlForView', () => {
  it('datos: la sentencia que se ejecutó', () => {
    expect(sqlForView({ ...base, subTab: 'data', introspection })).toBe('SELECT 1')
  })

  it('estructura y relaciones: consultas del catálogo del motor', () => {
    expect(sqlForView({ ...base, subTab: 'structure', introspection })).toBe('-- estructura public.clientes')
    expect(sqlForView({ ...base, subTab: 'relations', introspection })).toBe('-- relaciones public.clientes')
  })

  it('sin catálogo: el DDL o un SELECT', () => {
    expect(sqlForView({ ...base, subTab: 'structure' })).toContain('SELECT * FROM')
    expect(sqlForView({ ...base, subTab: 'structure', ddl: 'CREATE TABLE…' })).toBe('CREATE TABLE…')
  })
})

describe('parseQualifiedName', () => {
  it('separa esquema y tabla', () => {
    expect(parseQualifiedName('ventas.pedidos')).toEqual({ schema: 'ventas', table: 'pedidos' })
    expect(parseQualifiedName('pedidos', 'main')).toEqual({ schema: 'main', table: 'pedidos' })
  })
})
