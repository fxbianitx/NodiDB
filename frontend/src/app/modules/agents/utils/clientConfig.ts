import type { AgentStatus } from '../types/agents.types'

type Server = Pick<AgentStatus, 'url' | 'token' | 'executable'>

/** Claude Code: un comando en la terminal. */
export const claudeCodeCommand = (s: Server): string =>
  `claude mcp add --transport http nodidb ${s.url} --header "Authorization: Bearer ${s.token}"`

/** Clientes que se conectan por HTTP (Cursor, Windsurf, VS Code…): URL y cabecera con la clave. */
export const httpConfig = (s: Server): string =>
  JSON.stringify({ mcpServers: { nodidb: { type: 'http', url: s.url, headers: { Authorization: `Bearer ${s.token}` } } } }, null, 2)

/** Clientes que lanzan un proceso (Claude Desktop): el puente `nodidb mcp`, que lee la clave él solo. */
export const stdioConfig = (s: Server): string =>
  JSON.stringify({ mcpServers: { nodidb: { command: s.executable, args: ['mcp'] } } }, null, 2)

/** Enlace de ejemplo que abre una tabla filtrada. */
export function tableLink(connection: string, table: string, filters: string[] = []): string {
  const q = new URLSearchParams({ connection, table })
  for (const f of filters) q.append('filter', f)
  return `nodidb://open?${q.toString().replace(/\+/g, '%20')}`
}

/** Muestra la clave tapada salvo los últimos caracteres. */
export const maskToken = (token: string): string => (token ? `${'•'.repeat(12)}${token.slice(-6)}` : '')
