// API pública del módulo updates: lo único que otros módulos pueden importar.
export { default as UpdateButton } from './components/UpdateButton'
export { useAutoUpdateCheck } from './hooks/useAutoUpdateCheck'
export { useUpdatesStore } from './state/updatesStore'
export { updateStatusText } from './utils/statusText'
export type { UpdateStatus } from './types/updates.types'
