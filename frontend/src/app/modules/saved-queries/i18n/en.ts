import type { es } from './es'

export const en: typeof es = {
  saveQueryDialog: {
    saveQuery: 'Save query',
    description: 'Description',
    linkToTheCurrentConnection: (connectionName) => `Link to the current connection (${connectionName})`,
    linkToTheCurrentConnection2: 'Link to the current connection',
  },
  savedQueriesSidebar: {
    searchQueries: 'Search queries…',
    searchSavedQueries: 'Search saved queries',
    noSavedQueries: 'No saved queries',
    saveAQueryWithFrom: (saveQuery) => `Save a query with ${saveQuery} from the editor.`,
  },
  savedQueryDialogs: {
    folderFor: (name) => `Folder for “${name}”`,
    querySaved: (name) => `Query saved: ${name}`,
    deleteQuery: 'Delete query',
    deleteThisCantBeUndone: (name) => `Delete “${name}”? This can’t be undone.`,
  },
  useSavedQueries: {
    queryDuplicated: 'Query duplicated',
    queryDeleted: 'Query deleted',
  },
}
