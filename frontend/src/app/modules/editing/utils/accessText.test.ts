import { describe, expect, it } from 'vitest'
import { accessReasonText, connectionAccessText } from './accessText'

describe('accessText', () => {
  it('explica cada motivo y nombra al usuario', () => {
    expect(connectionAccessText({ writable: true, user: 'dev' })).toMatchObject({ label: 'Lectura y escritura' })
    expect(connectionAccessText({ writable: true, user: 'dev' }).description).toContain('«dev»')
    expect(connectionAccessText({ writable: false, reason: 'replica' }).label).toBe('Réplica · solo lectura')
    expect(connectionAccessText({ writable: false, reason: 'read_only_setting', user: 'app' }).description).toContain('Usuario: «app»')
    expect(accessReasonText('no_primary_key').label).toBe('Sin clave primaria')
    expect(accessReasonText(undefined).label).toBe('Solo lectura')
  })
})
