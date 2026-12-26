import { describe, expect, it } from 'vitest'
import { formatCell, isClipped, parseJsonValue } from './formatCell'
import { hasRoundedNumbers, reformatJson } from './exactJson'
import { viewerText } from './viewerText'

describe('JSON con números grandes', () => {
  it('los reconoce', () => {
    expect(hasRoundedNumbers('{"a": 9007199254740993}')).toBe(true)
    expect(hasRoundedNumbers('[0.12345678901234567891]')).toBe(true)
    expect(hasRoundedNumbers('{"9007199254740993": "12345678901234567890", "b": 1.5e3, "c": 1000000000000000000000}')).toBe(false)
  })
  it('formatea sin cambiarlos', () => {
    expect(reformatJson('{"a":9007199254740993,"b":[1,"x\\"1"]}', 2)).toBe('{\n  "a": 9007199254740993,\n  "b": [\n    1,\n    "x\\"1"\n  ]\n}')
    expect(reformatJson('{ "a" : -12345678901234567890 }')).toBe('{"a":-12345678901234567890}')
    expect(() => reformatJson('{a}')).toThrow()
  })
  it('se ven igual en la tabla y en el visor', () => {
    const raw = '{"a": 9007199254740993}'
    expect(formatCell(raw, 'jsonb').text).toBe(raw)
    expect(parseJsonValue(raw)).toBeNull()
    expect(viewerText(raw)).toMatchObject({ text: '{\n  "a": 9007199254740993\n}', json: null })
  })
})

it('reconoce un valor recortado por el backend', () => {
  expect(isClipped('xxx…\u2063[recortado: 2.0 MB en total]')).toBe(true)
  expect(isClipped('xxx… [recortado]')).toBe(false)
  expect(isClipped(null)).toBe(false)
})

it('no esconde las fracciones de segundo', () => {
  expect(formatCell('23:59:59.123456', 'time').text).toBe('23:59:59.123456')
  expect(formatCell('2025-03-01T12:00:00.000Z', 'timestamptz').text).toBe('2025-03-01 12:00:00Z')
  expect(formatCell('infinity', 'timestamp').text).toBe('infinity')
})
