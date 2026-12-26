// API pública del módulo history: lo único que otros módulos pueden importar.
export { default as HistorySidebar } from './components/HistorySidebar'
export { addHistoryEntry, useHistory } from './hooks/useHistory'
export type { QueryHistoryEntry, HistoryStatus } from './types/history.types'
