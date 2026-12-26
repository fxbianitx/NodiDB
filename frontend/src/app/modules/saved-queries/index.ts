// API pública del módulo saved-queries: lo único que otros módulos pueden importar.
export { default as SavedQueriesSidebar } from './components/SavedQueriesSidebar'
export { default as SavedQueryDialogs } from './components/SavedQueryDialogs'
export { onSavedQueries, useSavedQueries, saveQueryToLibrary, updateSavedQueryData } from './hooks/useSavedQueries'
export { openSaveQueryDialog } from './state/savedDialogsStore'
export type { SavedQuery, SavedQueryDraft, SaveDialogRequest } from './types/saved-query.types'
