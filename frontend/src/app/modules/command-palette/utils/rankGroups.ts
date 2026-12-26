import { GROUP_ORDER } from '../constants/palette.constants'
import type { PaletteItem } from '../types/palette.types'

/**
 * Cada grupo con lo mejor primero, y delante el grupo que más se parece a lo escrito: al buscar `clientes`, la tabla
 * va antes que una acción que solo comparte letras. A igualdad (o sin escribir nada), el orden de siempre.
 */
export function rankGroups(items: PaletteItem[], perGroup: number): PaletteItem[] {
  return GROUP_ORDER.map((g) => items.filter((i) => i.group === g).sort((a, b) => b.score - a.score).slice(0, perGroup))
    .filter((list) => list.length > 0)
    .sort((a, b) => b[0].score - a[0].score)
    .flat()
}
