import { plural } from '@/app/i18n/plural'
import type { es } from './es'

export const en: typeof es = {
  buildNodeMenu: {
    viewStructure: 'View structure',
    viewDdl: 'View DDL',
    viewErDiagram: 'View ER diagram',
    copyFullName: 'Copy full name',
    fullNameCopied: 'Full name copied',
  },
  databaseSelector: {
    database: 'Database',
    schema: 'Schema',
  },
  errorRow: {
    couldntLoad: 'Couldn’t load ·',
  },
  explorerActionButtons: {
    collapseAll: 'Collapse all',
    filter: 'Filter',
  },
  explorerContent: {
    noTables: 'No tables',
    isEmpty: (name) => (name ? `“${name}” has no tables or views yet.` : 'There are no tables or views yet.'),
  },
  explorerConstants: {
    functions: 'Functions',
  },
  filterInput: {
    filterTables: 'Filter tables…',
    filterTables2: 'Filter tables',
  },
  searchResults: {
    searching: 'Searching…',
    noTableOrViewMatches: (query) => `No table or view matches “${query}”.`,
    loadingSchemas: 'Loading schemas…',
  },
  tableTooltip: {
    rows: (n) => `~${plural(n, 'row', 'rows')}`,
  },
  treeView: {
    databaseExplorer: 'Database explorer',
  },
}
