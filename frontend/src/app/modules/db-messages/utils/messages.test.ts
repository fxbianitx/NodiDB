import { describe, expect, it } from 'vitest'
import { CommandError } from '@/app/api'
import { explain, showsOriginal } from './explain'
import { helpText } from './helpText'
import { APP_ENGINE, isDbMessage, toDbMessage } from './toDbMessage'

describe('toDbMessage', () => {
  it('deja pasar un DbMessage tal cual', () => {
    const m = { engine: 'postgres', severity: 'warning' as const, message: 'x' }
    expect(toDbMessage(m)).toBe(m)
  })

  it('usa el db estructurado de un error de comando', () => {
    const db = { engine: 'sqlite', severity: 'error' as const, message: 'no such table: t' }
    expect(toDbMessage({ message: 'otro', db })).toBe(db)
  })

  it('convierte errores sueltos en mensajes de la app con su código', () => {
    expect(toDbMessage(new Error('falló'))).toEqual({ engine: APP_ENGINE, severity: 'error', message: 'falló' })
    expect(toDbMessage({ message: 'sin red', code: 'CONNECTION' })).toMatchObject({ engine: APP_ENGINE, code: 'CONNECTION' })
    expect(toDbMessage(undefined, 'por defecto').message).toBe('por defecto')
  })

  it('reconoce CommandError', () => {
    expect(CommandError).toBeDefined()
    expect(isDbMessage({ engine: 'a', severity: 'error', message: '' })).toBe(true)
    expect(isDbMessage({ message: '' })).toBe(false)
  })
})

describe('explain', () => {
  it('usa la estrategia del motor', () => {
    expect(explain({ engine: 'postgres', severity: 'error', code: '42P01', message: 'relation "x" does not exist' }).title).toBe('La tabla no existe')
  })

  it('errores propios por código, con el texto concreto como explicación', () => {
    const m = { engine: APP_ENGINE, severity: 'error' as const, code: 'PGPASS', message: 'No existe «~/.pgpass».' }
    const e = explain(m)
    expect(e.title).toBe('Problema con .pgpass')
    expect(showsOriginal(m, e)).toBe(false)
  })

  it('genérico según la gravedad si nadie lo conoce', () => {
    expect(explain({ engine: 'motor-raro', severity: 'warning', message: 'x' }).title).toBe('Advertencia del servidor')
    expect(explain({ engine: APP_ENGINE, severity: 'error', message: 'x' }).title).toBe('Algo salió mal')
  })
})

describe('copiar un mensaje para pedir ayuda', () => {
  it('lleva el motor, el código, el texto original y dónde', () => {
    const text = helpText({ engine: 'postgres', severity: 'error', code: '42703', message: 'column "x" does not exist', hint: 'Perhaps…' }, { line: 2, column: 8 })
    expect(text).toMatch(/^Error 42703 · postgres · NodiDB /)
    expect(text).toContain('column "x" does not exist')
    expect(text).toMatch(/Perhaps…/)
    expect(text).toMatch(/2.*8$/)
  })
})
