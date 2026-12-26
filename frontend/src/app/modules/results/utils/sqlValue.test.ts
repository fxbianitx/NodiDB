import { describe, expect, it } from 'vitest'
import { sqlLiteral } from './sqlValue'

describe('sqlLiteral', () => {
  it('escribe las listas de PostgreSQL con llaves', () => {
    expect(sqlLiteral([1, null, -3], 'integer[]', 'postgres')).toBe("'{1,NULL,-3}'")
    expect(sqlLiteral(['a b', 'null', '', 'c"d', 'x\\y', "it's"], 'text[]', 'postgres')).toBe(`'{"a b","null","","c\\"d","x\\\\y",it''s}'`)
    expect(sqlLiteral([[1, 2], [3, 4]], 'integer[]', 'cockroachdb')).toBe("'{{1,2},{3,4}}'")
    expect(sqlLiteral([{ a: 1 }, 's'], 'jsonb[]', 'postgres')).toBe(`'{"{\\"a\\":1}","\\"s\\""}'`)
  })

  it('un texto dentro de una columna JSON conserva sus comillas', () => {
    expect(sqlLiteral('hola', 'jsonb', 'postgres')).toBe(`'"hola"'`)
    expect(sqlLiteral('{"a": 9007199254740993}', 'json', 'mysql')).toBe(`'{"a": 9007199254740993}'`)
    expect(sqlLiteral([1, 2], 'jsonb', 'postgres')).toBe("'[1,2]'")
    expect(sqlLiteral('{"a": 1}', 'json', 'sqlite')).toBe(`'{"a": 1}'`)
  })

  it('usa los literales de cada motor', () => {
    expect(sqlLiteral(true, 'bit', 'mssql')).toBe('1')
    expect(sqlLiteral('ñ', 'nvarchar', 'mssql')).toBe("N'ñ'")
    expect(sqlLiteral('a\\b', 'text', 'mysql')).toBe("'a\\\\b'")
    expect(sqlLiteral('a\\b', 'text', 'postgres')).toBe("'a\\b'")
    expect(sqlLiteral('(binario 5 B)', 'bytea', 'postgres')).toBe('NULL /* binario 5 B */')
  })

  it('ClickHouse y DuckDB: listas, mapas, tuplas y estructuras', () => {
    expect(sqlLiteral(['a b', null], 'Array(Nullable(String))', 'clickhouse')).toBe("['a b', NULL]")
    expect(sqlLiteral({ 'k 1': 1 }, 'Map(String, Int32)', 'clickhouse')).toBe("map('k 1', 1)")
    expect(sqlLiteral({ a: 6, 'b c': ['m'] }, 'Tuple(a Int32, `b c` Array(String))', 'clickhouse')).toBe("tuple(6, ['m'])")
    expect(sqlLiteral([['p', '2024-01-02']], 'Array(Tuple(String, Date))', 'clickhouse')).toBe("[tuple('p', '2024-01-02')]")
    expect(sqlLiteral([1, null], 'integer[]', 'duckdb')).toBe('[1, NULL]')
    expect(sqlLiteral({ x: 1, y: 'dos' }, 'struct', 'duckdb')).toBe("{'x': 1, 'y': 'dos'}")
    expect(sqlLiteral({ k: 1 }, 'map', 'duckdb')).toBe("MAP {'k': 1}")
  })
})
