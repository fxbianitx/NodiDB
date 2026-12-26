import type { PaletteGroup } from '../types/palette.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export const GROUP_ORDER: PaletteGroup[] = ['actions', 'connections', 'tables', 'savedQueries', 'recent']
/** Encabezado de cada grupo de la paleta. */
export const groupLabel = (g: PaletteGroup): string =>
  ({ actions: txt.paletteConstants.actions, connections: common.connections, tables: common.tables, savedQueries: common.savedQueries, recent: common.recent })[g]

export const MAX_PER_GROUP = 8
export const RECENT_COUNT = 5

export const PREFIX_HELP = [
  { prefix: '>', get label() { return txt.paletteConstants.actionsOnly } },
  { prefix: '@', get label() { return txt.paletteConstants.tablesOnly } },
  { prefix: '#', get label() { return txt.paletteConstants.savedQueriesOnly } },
]
