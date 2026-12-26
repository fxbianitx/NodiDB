import { plural } from '@/app/i18n/plural'

export const es = {
  clearHistoryDialog: {
    clearHistory: 'Limpiar historial',
    everyHistoryEntryWillBe: 'Se eliminarán todas las entradas del historial. Esta acción no se puede deshacer.',
    clear: 'Limpiar',
  },
  groupByDay: {
    today: 'Hoy',
    yesterday: 'Ayer',
  },
  historyItem: {
    canceled: 'Cancelada',
    rows: (n: string) => plural(n, 'fila', 'filas'),
  },
  historySidebar: {
    openInNewTab: 'Abrir en nueva pestaña',
    insertIntoTheCurrentTab: 'Insertar en la pestaña actual',
    saveAsQuery: 'Guardar como consulta',
    removeFromHistory: 'Eliminar del historial',
    noHistory: 'Sin historial',
    theQueriesYouRunWill: 'Las consultas que ejecutes aparecerán aquí.',
    noEntriesMatchTheFilters: 'Ninguna entrada coincide con los filtros.',
    clearFilters: 'Quitar filtros',
  },
  historyToolbar: {
    searchHistory: 'Buscar en el historial…',
    searchHistory2: 'Buscar en el historial',
    allConnections: 'Todas las conexiones',
    status: 'Estado',
    all: 'Todos',
    successful: 'Correctas',
    failed: 'Con error',
    clearHistory: 'Limpiar historial',
  },
  useHistory: {
    couldntLoadTheHistory: 'No se pudo cargar el historial',
    historyCleared: 'Historial limpiado',
  },
}
