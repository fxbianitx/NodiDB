import { describe, expect, it } from 'vitest'
import { updateStatusText } from './statusText'

describe('updateStatusText', () => {
  it('muestra el progreso de la descarga', () => {
    expect(updateStatusText({ kind: 'downloading', version: '0.2.0', downloaded: 5 * 1024 * 1024, total: 20 * 1024 * 1024 })).toBe(
      'Descargando 0.2.0: 25 % de 20.0 MB…',
    )
    expect(updateStatusText({ kind: 'downloading', version: '0.2.0', downloaded: 1024 * 1024 })).toBe('Descargando 0.2.0: 1.0 MB…')
  })
  it('avisa de la versión nueva', () => {
    expect(updateStatusText({ kind: 'available', version: '0.2.0' })).toBe('NodiDB 0.2.0 está disponible.')
  })
})
