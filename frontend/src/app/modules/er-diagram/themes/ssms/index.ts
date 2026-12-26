import { markerId } from '../markerTones'
import type { DiagramTheme } from '../types'
import SsmsLegend from './SsmsLegend'
import SsmsMarkers from './SsmsMarkers'
import SsmsPipe from './SsmsPipe'
import SsmsTable, { SSMS_EXTRA_BOTTOM } from './SsmsTable'

/** Imita los diagramas de SQL Server Management Studio. */
export const ssmsTheme: DiagramTheme = {
  canvasClass: 'er-theme-ssms',
  forceLight: true,
  background: 'none',
  extraBottom: SSMS_EXTRA_BOTTOM,
  cornerRadius: 0,
  Table: SsmsTable,
  Markers: SsmsMarkers,
  Underlay: SsmsPipe,
  Legend: SsmsLegend,
  // Continuas siempre: en SSMS la discontinua significa FK deshabilitada, no opcional.
  edge: ({ relation, tone }) => ({
    start: markerId('ssms-key', tone),
    end: markerId(relation.unique ? 'ssms-key' : 'ssms-inf', tone),
    dashed: false,
    width: 1,
    hideStroke: true,
  }),
}
