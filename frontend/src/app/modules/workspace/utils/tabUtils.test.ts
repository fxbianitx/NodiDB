import { describe, expect, it, vi } from 'vitest'

// tabUtils importa el editor de consultas (Monaco) solo para las instantáneas; no hace falta aquí.
vi.mock('@/app/modules/query-editor', () => ({ getQueryTabSnapshot: () => undefined }))

const { tableTabTitle, usesBottomPanel } = await import('./tabUtils')

describe('tableTabTitle', () => {
  it('omite el esquema por defecto del motor', () => {
    expect(tableTabTitle('public', 'clientes', 'public')).toBe('clientes')
    expect(tableTabTitle('main', 'clientes', 'main')).toBe('clientes')
    expect(tableTabTitle('ventas', 'clientes', 'public')).toBe('ventas.clientes')
  })
})

describe('usesBottomPanel', () => {
  it('solo las consultas tienen panel inferior', () => {
    expect(usesBottomPanel({ kind: 'query' })).toBe(true)
    expect(usesBottomPanel({ kind: 'table' })).toBe(false)
    expect(usesBottomPanel({ kind: 'er' })).toBe(false)
    expect(usesBottomPanel(null)).toBe(false)
  })
})
