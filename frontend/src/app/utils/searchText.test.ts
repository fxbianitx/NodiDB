import { expect, it } from 'vitest'
import { matchesText, splitMatch } from './searchText'

it('busca sin distinguir acentos ni mayúsculas', () => {
  expect(matchesText('Año fiscal', 'ano')).toBe(true)
  expect(matchesText('anio', 'AÑO')).toBe(false)
  expect(matchesText('CAFÉ', 'cafe')).toBe(true)
  // Escrito con el acento aparte, como los nombres de archivo del Mac.
  expect(matchesText('an\u0303o', 'año')).toBe(true)
  expect(matchesText('lo que sea', '  ')).toBe(true)
})

it('resalta la coincidencia tal como está escrita', () => {
  expect(splitMatch('El Año fiscal', 'ano')).toEqual(['El ', 'Año', ' fiscal'])
  expect(splitMatch('İstanbul', 'stan')).toEqual(['İ', 'stan', 'bul'])
  expect(splitMatch('tabla', 'x')).toEqual(['tabla', '', ''])
})
