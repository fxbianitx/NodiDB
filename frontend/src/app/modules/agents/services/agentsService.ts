import { backendLanguageReady, invoke, isDesktopApp } from '@/app/api'
// Importar los mocks los inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/agents.mock'
import type { AgentClient, AgentRequest, AgentSettingsPatch, AgentStatus } from '../types/agents.types'

export const getAgentStatus = () => invoke<AgentStatus>('get_agent_settings')
export const updateAgentSettings = (patch: AgentSettingsPatch) => invoke<AgentStatus>('set_agent_settings', patch)
export const regenerateAgentToken = () => invoke<AgentStatus>('regenerate_agent_token')
/** IAs instaladas y si ya tienen NodiDB. Conectar añade solo la entrada `nodidb` a su configuración. */
export async function listAgentClients(): Promise<AgentClient[]> {
  await backendLanguageReady() // las indicaciones de cada IA vienen de Rust, ya en su idioma
  return invoke<AgentClient[]>('list_agent_clients')
}
export const connectAgentClient = (id: string) => invoke<AgentClient[]>('connect_agent_client', { id })
export const disconnectAgentClient = (id: string) => invoke<AgentClient[]>('disconnect_agent_client', { id })
/** Peticiones pendientes de abrir (se vacían al leerlas). */
export const takeAgentRequests = () => invoke<AgentRequest[]>('take_agent_requests')

/** Aviso de que hay peticiones nuevas. Devuelve la función para dejar de escuchar. */
export async function onAgentRequests(cb: () => void): Promise<() => void> {
  if (!isDesktopApp()) return () => {}
  const { listen } = await import('@tauri-apps/api/event')
  return listen('agent-open', () => cb())
}
