import './commands/connectionCommands'

// API pública del módulo connections: lo único que otros módulos pueden importar.
export { default as ConnectionsHome } from './components/home/ConnectionsHome'
export { default as ConnectionSwitcher } from './components/switcher/ConnectionSwitcher'
export { default as EngineBadge } from './components/EngineBadge'
export { default as EnvironmentBadge } from './components/EnvironmentBadge'
export { default as SecretPromptDialog } from './components/SecretPromptDialog'
export { useConnections, loadConnectionsOnce } from './hooks/useConnections'
export { connectionActions } from './hooks/useConnectionActions'
export { getConnectionById } from './state/connectionsStore'
export { useConnectionState } from './hooks/useConnectionState'
export { connectionAddress } from './utils/connectionMapper'
export { defaultSchemaOf, previewSqlOf } from './utils/defaultSchema'
export { explainPrefixOf } from './utils/explainPlan'
export { useWindowConnection } from './hooks/useWindowConnection'
export { findEngine, getEngine } from './engines'
export type { EngineDefinition, ExplainedMessage, Introspection, SqlDialect } from './engines'
export type {
  Connection,
  ConnectionDraft,
  ConnectionStatus,
  ConnectionColor,
  DbEngine,
  TestConnectionResult,
} from './types/connection.types'
