import { describe, expect, it } from 'vitest'
import { checkDraft, optionHint, booleanValues } from './cellValue'

const d = (text: string, isNull = false) => ({ text, isNull })

describe('valor de la celda', () => {
  it('vacío es NULL salvo en texto', () => {
    expect(checkDraft(d(''), { kind: 'number', nullable: true })).toEqual({ ok: true, draft: d('', true) })
    expect(checkDraft(d('  '), { kind: 'date', nullable: true })).toEqual({ ok: true, draft: d('', true) })
    expect(checkDraft(d(''), { kind: 'text', nullable: true })).toEqual({ ok: true, draft: d('') })
    expect(checkDraft(d(''))).toEqual({ ok: true, draft: d('') })
    expect(checkDraft(d(''), { kind: 'number', nullable: false }).ok).toBe(false)
    expect(checkDraft(d('', true), { kind: 'text', nullable: false }).ok).toBe(false)
  })

  it('comprueba números, JSON, fechas y opciones', () => {
    expect(checkDraft(d(' 12.50 '), { kind: 'number', nullable: true })).toEqual({ ok: true, draft: d('12.50') })
    expect(checkDraft(d('-1e3'), { kind: 'number', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('12,5'), { kind: 'number', nullable: true }).ok).toBe(false)
    expect(checkDraft(d('{"a": 1}'), { kind: 'json', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('{a: 1}'), { kind: 'json', nullable: true }).ok).toBe(false)
    expect(checkDraft(d('2024-02-30'), { kind: 'date', nullable: true }).ok).toBe(false)
    expect(checkDraft(d('0000-00-00'), { kind: 'date', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('0000-00-00 00:00:00'), { kind: 'date_time', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('0000-00-01'), { kind: 'date', nullable: true }).ok).toBe(false)
    expect(checkDraft(d('infinity'), { kind: 'date_time', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('2024-02-03T04:05:06Z'), { kind: 'date_time_tz', nullable: true }).ok).toBe(true)
    expect(checkDraft(d('otro'), { kind: 'enum', nullable: true, options: ['a', 'b'] }).ok).toBe(false)
    expect(checkDraft(d('a'), { kind: 'enum', nullable: true, options: ['a', 'b'] }).ok).toBe(true)
    expect(optionHint('1', 'boolean')).toBe('verdadero')
    expect(optionHint('false', 'boolean')).toBe('falso')
    expect(optionHint('1', 'enum')).toBeNull()
  })
})

describe('casilla de booleanos', () => {
  it('reconoce el valor verdadero y el falso de cada motor', () => {
    expect(booleanValues(['true', 'false'])).toEqual({ on: 'true', off: 'false' })
    expect(booleanValues(['1', '0'])).toEqual({ on: '1', off: '0' })
    // Opciones que no son un booleano claro: se queda la lista.
    expect(booleanValues(['si', 'no'])).toBeNull()
    expect(booleanValues(['true'])).toBeNull()
    expect(booleanValues(undefined)).toBeNull()
  })
})
