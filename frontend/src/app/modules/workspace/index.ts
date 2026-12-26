// API pública del módulo workspace: lo único que otros módulos pueden importar.
import './commands/workspaceCommands'
export { default as WorkspacePage } from './pages/WorkspacePage'
export { useWorkspaceStore } from './state/workspaceStore'
export { useWorkspaceTabs } from './hooks/useWorkspaceTabs'
export { openTableTab } from './utils/openTableTab'
export type { Tab, TabKind, OpenTabInput } from './types/tab.types'
