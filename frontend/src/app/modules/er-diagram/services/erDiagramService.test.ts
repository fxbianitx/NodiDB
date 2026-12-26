import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/api', () => ({ invoke: vi.fn(), isDesktopApp: () => false }))
vi.mock('../data/erDiagram.mock', () => ({}))
vi.mock('../data/savedDiagrams.mock', () => ({}))

const { parseLegacyLayoutKey } = await import('./erDiagramService')

describe('parseLegacyLayoutKey', () => {
  it('separa conexión, base y esquema', () => {
    expect(parseLegacyLayoutKey('nodidb.er-layout:c1:tienda:public')).toEqual({ connectionId: 'c1', database: 'tienda', schema: 'public' })
    expect(parseLegacyLayoutKey('nodidb.er-layout:c1:a:b:public')).toEqual({ connectionId: 'c1', database: 'a:b', schema: 'public' })
    expect(parseLegacyLayoutKey('nodidb.er-layout:c1:tienda:')).toEqual({ connectionId: 'c1', database: 'tienda', schema: '' })
  })
  it('descarta claves que no encajan', () => {
    expect(parseLegacyLayoutKey('nodidb.er-layout:c1:tienda')).toBeNull()
    expect(parseLegacyLayoutKey('otra:c1:a:b')).toBeNull()
  })
})
