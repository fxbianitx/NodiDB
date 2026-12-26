/** Filtro del visor que pide un agente o un enlace (siempre columna + operador + valor). */
export interface AgentFilter {
  column: string
  operator: string
  value: string
  value2?: string
}

/** Lo que el backend pide abrir (evento `agent-open` + `take_agent_requests`). */
export type AgentRequest =
  | { kind: 'table'; connectionId: string; database?: string; schema: string; table: string; filters: AgentFilter[]; where?: string }
  | { kind: 'query'; connectionId: string; database?: string; sql: string }
  | { kind: 'notice'; message: string }

/** Estado del servidor MCP (`get_agent_settings`). */
export interface AgentStatus {
  enabled: boolean
  running: boolean
  port: number
  url: string
  /** Clave que el agente manda en `Authorization: Bearer …`. */
  token: string
  heavyQueryRows: number
  /** Ejecutable de NodiDB, para el puente `nodidb mcp`. */
  executable: string
  error: string | null
}

/** Una IA que puede usar NodiDB (`list_agent_clients`). */
export interface AgentClient {
  id: string
  name: string
  /** Qué hacer tras conectar para que la IA lo vea. */
  hint: string
  installed: boolean
  connected: boolean
  /** Conectada con otra clave o puerto: volver a conectar lo arregla. */
  outdated: boolean
  configPath: string
}

export interface AgentSettingsPatch {
  enabled?: boolean
  port?: number
  heavyQueryRows?: number
}
