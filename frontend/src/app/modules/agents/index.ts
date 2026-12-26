// API pública del módulo agents (agentes de IA por MCP y enlaces nodidb://): lo único que otros módulos pueden importar.
export { useAgentRequests } from './hooks/useAgentRequests'
export { connectAgentClient, disconnectAgentClient, getAgentStatus, listAgentClients, regenerateAgentToken, updateAgentSettings } from './services/agentsService'
export { claudeCodeCommand, httpConfig, maskToken, stdioConfig, tableLink } from './utils/clientConfig'
export type { AgentClient, AgentStatus, AgentSettingsPatch } from './types/agents.types'
