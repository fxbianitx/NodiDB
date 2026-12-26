import { describe, expect, it } from 'vitest'
import type { DbMessage } from '@/app/api'
import { explainPostgresMessage } from './postgres'
import { explainSqliteMessage } from './sqlite'
import { explainMssqlMessage } from './mssql'
import { explainMysqlMessage } from './mysql'

const pg = (m: Partial<DbMessage>): DbMessage => ({ engine: 'postgres', severity: 'error', message: '', ...m })
const lite = (m: Partial<DbMessage>): DbMessage => ({ engine: 'sqlite', severity: 'error', message: '', ...m })

describe('catálogo de PostgreSQL', () => {
  it('explica por SQLSTATE con los datos estructurados', () => {
    const e = explainPostgresMessage(pg({ code: '23505', table: 'clientes', constraint: 'clientes_email_key' }))
    expect(e?.title).toBe('Valor duplicado')
    expect(e?.explanation).toContain('clientes')
    expect(e?.explanation).toContain('clientes_email_key')
  })

  it('cae en la clase si el código concreto no está', () => {
    expect(explainPostgresMessage(pg({ code: '23999' }))?.title).toBeTruthy()
  })

  it('los avisos (RAISE NOTICE) no se presentan como error', () => {
    expect(explainPostgresMessage(pg({ code: '00000', severity: 'notice' }))?.title).toBe('Mensaje del servidor')
  })

  it('sin código no inventa nada', () => {
    expect(explainPostgresMessage(pg({}))).toBeUndefined()
  })
})

describe('catálogo de SQLite', () => {
  it('explica por nombre de código extendido', () => {
    const e = explainSqliteMessage(lite({ code: 'SQLITE_CONSTRAINT_UNIQUE', table: 't', column: 'email' }))
    expect(e?.title).toBe('Valor duplicado')
  })

  it('reconoce el texto cuando el código es genérico', () => {
    const e = explainSqliteMessage(lite({ code: 'SQLITE_ERROR', message: 'no such table: ventas', table: 'ventas' }))
    expect(e?.title).toBe('La tabla no existe')
  })
})

describe('catálogo de MySQL', () => {
  const my = (m: Partial<DbMessage>): DbMessage => ({ engine: 'mysql', severity: 'error', message: '', ...m })

  it('explica por número de error con los datos que extrae el backend', () => {
    const e = explainMysqlMessage(my({ code: '1062', table: 'customers', constraint: 'email' }))
    expect(e?.title).toBe('Valor duplicado')
    expect(e?.explanation).toContain('customers')
    expect(explainMysqlMessage(my({ code: '1792' }))?.title).toBe('Conexión de solo lectura')
  })

  it('una nota con el mismo número que un error tiene otro sentido', () => {
    expect(explainMysqlMessage(my({ code: '1051', severity: 'notice' }))?.title).toBe('La tabla no existía')
    expect(explainMysqlMessage(my({ code: '1051' }))?.title).toBe('La tabla no existe')
  })

  it('lee el nombre del texto cuando no viene aparte', () => {
    expect(explainMysqlMessage(my({ code: '1049', message: "Unknown database 'ventas'" }))?.explanation).toContain('«ventas»')
  })
})

describe('catálogo de SQL Server', () => {
  const ms = (m: Partial<DbMessage>): DbMessage => ({ engine: 'mssql', severity: 'error', message: '', ...m })

  it('explica por número de error con los datos que extrae el backend', () => {
    expect(explainMssqlMessage(ms({ code: '2627', table: 'customers', constraint: 'PK_customers' }))?.explanation).toContain('«PK_customers»')
    expect(explainMssqlMessage(ms({ code: '18456' }))?.title).toBe('Usuario o contraseña incorrectos')
  })

  it('distingue CHECK de clave foránea en el 547', () => {
    expect(explainMssqlMessage(ms({ code: '547', message: 'The UPDATE statement conflicted with the CHECK constraint "ck".' }))?.title).toBe('Restricción CHECK incumplida')
    expect(explainMssqlMessage(ms({ code: '547', message: 'conflicted with the FOREIGN KEY constraint "fk".' }))?.title).toBe('Referencia inválida (clave foránea)')
  })
})
