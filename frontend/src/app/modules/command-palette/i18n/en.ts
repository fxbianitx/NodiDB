import { plural } from '@/app/i18n/plural'
import type { es } from './es'

export const en: typeof es = {
  commandPalette: {
    typeACommandTableOr: 'Type a command, table, or query…',
  },
  paletteConstants: {
    actions: 'Actions',
    actionsOnly: 'Actions only',
    tablesOnly: 'Tables only',
    savedQueriesOnly: 'Saved queries only',
  },
  paletteList: {
    tryDifferentWordsOrA: 'Try different words or a prefix (>, @, #).',
  },
  usePaletteItems: {
    switchTo: (name) => `Switch to ${name}`,
    rows: (schema, estimatedRows) => `${schema} · ~${plural(estimatedRows, 'row', 'rows')}`,
  },
}
