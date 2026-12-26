import { plural } from '@/app/i18n/plural'

export const es = {
  buildNodeMenu: {
    viewStructure: 'Ver estructura',
    viewDdl: 'Ver DDL',
    viewErDiagram: 'Ver diagrama ER',
    copyFullName: 'Copiar nombre completo',
    fullNameCopied: 'Nombre completo copiado',
  },
  databaseSelector: {
    database: 'Base de datos',
    schema: 'Esquema',
  },
  errorRow: {
    couldntLoad: 'Error al cargar ·',
  },
  explorerActionButtons: {
    collapseAll: 'Colapsar todo',
    filter: 'Filtrar',
  },
  explorerContent: {
    noTables: 'Sin tablas',
    isEmpty: (name: string) => (name ? `«${name}» todavía no tiene tablas ni vistas.` : 'Todavía no hay tablas ni vistas.'),
  },
  explorerConstants: {
    functions: 'Funciones',
  },
  filterInput: {
    filterTables: 'Filtrar tablas…',
    filterTables2: 'Filtrar tablas',
  },
  searchResults: {
    searching: 'Buscando…',
    noTableOrViewMatches: (query: string) => `Ninguna tabla o vista coincide con "${query}".`,
    loadingSchemas: 'Cargando esquemas…',
  },
  tableTooltip: {
    rows: (n: string) => `~${plural(n, 'fila', 'filas')}`,
  },
  treeView: {
    databaseExplorer: 'Explorador de base de datos',
  },
}
