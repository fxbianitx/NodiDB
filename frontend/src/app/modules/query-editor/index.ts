import { lazy } from 'react'
// API pública del módulo query-editor: lo único que otros módulos pueden importar.
import './commands/queryCommands'
import './state/historyRecorder'

// Página cargada bajo demanda: su código (y el de sus dependencias pesadas) no entra en el arranque.
export const QueryEditorPage = lazy(() => import('./pages/QueryEditorPage'))
export { useQueryStatus } from './hooks/useQueryStatus'
export type { QueryStatus } from './hooks/useQueryStatus'
export { saveQueryTab, pruneQueryTabs, getQueryTabSnapshot } from './state/queryTabsStore'
export type { QueryRun, QueryResult, QueryError, QueryRunStatus, ColumnMeta } from './types/query.types'
export { useRunControls } from './hooks/useRunControls'
export { goToEditorPosition } from './state/editorNavStore'
export { useQueryRunsStore } from './state/queryRunsStore'
export type { RunLogEntry } from './types/query.types'
export { insertIntoActiveEditor, getActiveEditor } from './state/activeEditor'
export { singleTable } from './utils/tableRefs'
