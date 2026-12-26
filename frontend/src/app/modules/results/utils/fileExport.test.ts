import { describe, expect, it } from 'vitest'
import { FILE_FORMAT_ORDER, FILE_FORMATS, tableParts } from './fileExport'

describe('fileExport', () => {
  it('separa el nombre de la tabla en partes para los INSERT', () => {
    expect(tableParts('public.orders')).toEqual(['public', 'orders'])
    expect(tableParts('orders')).toEqual(['orders'])
    expect(tableParts('')).toEqual([])
  })

  it('todos los formatos del menú tienen extensión y solo Excel necesita la app de escritorio', () => {
    for (const f of FILE_FORMAT_ORDER) expect(FILE_FORMATS[f].ext).toMatch(/^[a-z]+$/)
    expect(FILE_FORMAT_ORDER.filter((f) => !FILE_FORMATS[f].inMemory)).toEqual(['xlsx'])
  })
})
