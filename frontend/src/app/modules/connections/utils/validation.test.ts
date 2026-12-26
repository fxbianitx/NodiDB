import { describe, expect, it } from 'vitest'
import type { ConnectionDraft, DbEngine } from '../types/connection.types'
import { changeAuthMethod, emptyDraft } from './draft'
import { sectionFields, validateDraft } from './validation'

const draft = (engine: DbEngine, mode: string): ConnectionDraft => {
  const d = emptyDraft(engine)
  return { ...d, ssl: { ...d.ssl, mode } }
}
const sslKeys = (d: ConnectionDraft) => sectionFields(d).ssl.map((f) => f.key)

describe('campos de cifrado', () => {
  it('el certificado de cliente solo se ofrece en los motores que lo admiten', () => {
    for (const engine of ['postgres', 'cockroachdb'] as const) expect(sslKeys(draft(engine, 'require'))).toContain('ssl.certPath')
    for (const [engine, mode] of [['mysql', 'required'], ['mariadb', 'required'], ['tidb', 'required'], ['clickhouse', 'on']] as const) {
      const keys = sslKeys(draft(engine, mode))
      expect(keys).toContain('ssl.caPath')
      expect(keys).not.toContain('ssl.certPath')
      expect(keys).not.toContain('ssl.keyPath')
    }
  })

  it('no se pide dos veces si ya lo pide el método de autenticación', () => {
    const d = changeAuthMethod(draft('cockroachdb', 'verify-full'), 'client-cert')
    expect(sectionFields(d).auth.map((f) => f.key)).toContain('ssl.certPath')
    expect(sslKeys(d)).toEqual(['ssl.mode', 'ssl.caPath', 'ssl.rejectUnauthorized'])
  })
})

describe('tiempo máximo por consulta', () => {
  it('vacío usa el de Ajustes; si se pone, entre 1 y 3600 s', () => {
    const error = (queryTimeoutSec: number) => validateDraft({ ...emptyDraft(), queryTimeoutSec }).errors.queryTimeoutSec
    expect(emptyDraft().queryTimeoutSec).toBe(0)
    expect([error(0), error(1), error(3600)]).toEqual([undefined, undefined, undefined])
    expect(error(3601)).toBeTruthy()
  })
})
