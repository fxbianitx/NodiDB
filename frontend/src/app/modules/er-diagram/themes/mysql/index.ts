import { markerId } from '../markerTones'
import type { DiagramTheme } from '../types'
import WorkbenchLegend from './WorkbenchLegend'
import WorkbenchMarkers from './WorkbenchMarkers'
import WorkbenchTable, { WORKBENCH_EXTRA_BOTTOM } from './WorkbenchTable'

/** Imita los diagramas EER de MySQL Workbench. */
export const mysqlTheme: DiagramTheme = {
  canvasClass: 'er-theme-mysql',
  forceLight: true,
  background: 'grid',
  extraBottom: WORKBENCH_EXTRA_BOTTOM,
  cornerRadius: 0,
  Table: WorkbenchTable,
  Markers: WorkbenchMarkers,
  Legend: WorkbenchLegend,
  // Discontinua = no identificadora (lo normal); continua = identificadora (la FK es parte de la PK de la hija).
  edge: ({ relation, identifying, tone }) => {
    const strong = tone !== 'normal'
    return {
      start: markerId(relation.nullable ? 'wb-zero-one' : 'wb-one', tone),
      end: markerId(relation.unique ? 'wb-one' : 'wb-many', tone),
      dashed: !identifying,
      width: strong ? 1.7 : 1.1,
    }
  },
}
