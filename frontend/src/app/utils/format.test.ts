import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

/** Los mismos números con el Mac en cada región. */
async function withSystem(language: string) {
  vi.resetModules()
  vi.stubGlobal('navigator', { language })
  const f = await import('./format')
  return [f.formatNumber(1000), f.formatDecimal(1234.5), f.formatCompact(1234)]
}

it('miles y decimales coherentes en cada región', async () => {
  expect(await withSystem('es-ES')).toEqual(['1.000', '1.234,5', '1,2k'])
  expect(await withSystem('es-PE')).toEqual(['1,000', '1,234.5', '1.2k'])
  expect(await withSystem('es-MX')).toEqual(['1,000', '1,234.5', '1.2k'])
  expect(await withSystem('es-AR')).toEqual(['1.000', '1.234,5', '1,2k'])
})
