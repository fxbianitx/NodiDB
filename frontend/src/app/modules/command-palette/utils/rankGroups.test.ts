import { expect, it } from 'vitest'
import type { PaletteGroup, PaletteItem } from '../types/palette.types'
import { fuzzyMatch } from './fuzzy'
import { rankGroups } from './rankGroups'

const item = (group: PaletteGroup, title: string, text: string) => ({ id: title, group, title, score: fuzzyMatch(text, title)?.score ?? 0 }) as PaletteItem
const titles = (list: PaletteItem[]) => list.map((i) => i.title)

it('la tabla que se busca va antes que una acción que solo comparte letras', () => {
  const list = [item('actions', 'Tema de color: Claro intenso', 'cli'), item('tables', 'pedidos_cli', 'cli'), item('tables', 'clientes', 'cli')]
  expect(titles(rankGroups(list, 8))).toEqual(['clientes', 'pedidos_cli', 'Tema de color: Claro intenso'])
})

it('sin escribir nada, el orden de siempre', () => {
  expect(titles(rankGroups([item('recent', 'select 1', ''), item('actions', 'Nueva consulta', '')], 8))).toEqual(['Nueva consulta', 'select 1'])
})
