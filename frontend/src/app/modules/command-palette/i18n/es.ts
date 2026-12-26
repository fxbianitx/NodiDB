import { plural } from '@/app/i18n/plural'

export const es = {
  commandPalette: {
    typeACommandTableOr: 'Escribe un comando, tabla o consulta…',
  },
  paletteConstants: {
    actions: 'Acciones',
    actionsOnly: 'Solo acciones',
    tablesOnly: 'Solo tablas',
    savedQueriesOnly: 'Solo consultas guardadas',
  },
  paletteList: {
    tryDifferentWordsOrA: 'Prueba con otras palabras o un prefijo (>, @, #).',
  },
  usePaletteItems: {
    switchTo: (name: string) => `Cambiar a ${name}`,
    rows: (schema: string, estimatedRows: string) => `${schema} · ~${plural(estimatedRows, 'fila', 'filas')}`,
  },
}
