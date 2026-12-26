import { describe, expect, it } from 'vitest'
import { analyzeRisks, confirmationFor } from './riskGuard'

const levels = (sql: string) => analyzeRisks(sql).map((r) => r.level)

describe('analyzeRisks', () => {
  it('detecta borrados y cambios masivos', () => {
    expect(analyzeRisks('DELETE FROM orders')[0].reason).toBe('DELETE sin WHERE: borra todas las filas de orders')
    expect(analyzeRisks('update public.users set active = false')[0].reason).toBe('UPDATE sin WHERE: cambia todas las filas de public.users')
    expect(analyzeRisks('TRUNCATE TABLE logs')[0].reason).toBe('TRUNCATE: vacía logs')
    expect(analyzeRisks('drop table if exists "Clientes"')[0].reason).toBe('DROP TABLE: elimina "Clientes"')
    expect(levels('ALTER TABLE t DROP COLUMN c')).toEqual(['destructive'])
  })

  it('con WHERE es una escritura normal; el WHERE de una subconsulta no cuenta', () => {
    expect(levels('DELETE FROM orders WHERE id = 5')).toEqual(['write'])
    expect(levels('UPDATE t SET a = (SELECT max(x) FROM y WHERE y.k = 1)')).toEqual(['destructive'])
    expect(levels("INSERT INTO t VALUES ('delete from x')")).toEqual(['write'])
  })

  it('las lecturas, los comentarios y EXPLAIN no cuentan; EXPLAIN ANALYZE sí', () => {
    expect(levels('SELECT * FROM orders -- delete from orders')).toEqual([])
    expect(levels('EXPLAIN DELETE FROM orders')).toEqual([])
    expect(levels('EXPLAIN ANALYZE DELETE FROM orders')).toEqual(['destructive'])
    expect(levels('select 1; delete from t where id = 1; drop view v')).toEqual(['write', 'destructive'])
  })
})

describe('confirmationFor', () => {
  const dev = { production: false, confirmProduction: true, confirmDestructive: true }
  const prod = { ...dev, production: true }

  it('en desarrollo solo confirma lo destructivo', () => {
    expect(confirmationFor('UPDATE t SET a = 1 WHERE id = 2', dev)).toBeNull()
    expect(confirmationFor('DELETE FROM t', dev)?.kind).toBe('destructive')
    expect(confirmationFor('DELETE FROM t', { ...dev, confirmDestructive: false })).toBeNull()
  })

  it('en producción confirma cualquier escritura, pero no los SELECT', () => {
    expect(confirmationFor('SELECT * FROM t', prod)).toBeNull()
    expect(confirmationFor('UPDATE t SET a = 1 WHERE id = 2', prod)?.kind).toBe('production')
    expect(confirmationFor('UPDATE t SET a = 1 WHERE id = 2', { ...prod, confirmProduction: false })).toBeNull()
    // Con varias sentencias se muestran todas las que escriben.
    expect(confirmationFor('insert into t values (1); delete from t', prod)?.risks).toHaveLength(2)
  })
})
