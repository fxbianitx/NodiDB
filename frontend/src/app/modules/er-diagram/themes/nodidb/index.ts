import { markerId } from '../markerTones'
import type { DiagramTheme } from '../types'
import NodiLegend from './NodiLegend'
import NodiMarkers from './NodiMarkers'
import NodiTable from './NodiTable'

/** Estilo propio: colores del tema de la app, puntos de fondo y pata de gallo. */
export const nodidbTheme: DiagramTheme = {
  background: 'dots',
  extraBottom: 0,
  cornerRadius: 6,
  Table: NodiTable,
  Markers: NodiMarkers,
  Legend: NodiLegend,
  edge: ({ relation, tone, notation }) => {
    const strong = tone !== 'normal'
    return {
      start: markerId(relation.nullable && notation === 'full' ? 'zero-one' : 'one', tone),
      end: markerId(relation.unique ? 'one' : 'many', tone),
      dashed: relation.nullable,
      width: strong ? 1.75 : 1.25,
    }
  },
}
