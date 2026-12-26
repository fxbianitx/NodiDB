import { registerMock } from '@/app/api'
import type { AgentClient, AgentSettingsPatch, AgentStatus } from '../types/agents.types'

// En el navegador no hay servidor MCP: se simula el estado para poder ver la sección de Ajustes.
let status: AgentStatus = {
  enabled: false,
  running: false,
  port: 47615,
  url: 'http://127.0.0.1:47615/mcp',
  token: '',
  heavyQueryRows: 1_000_000,
  executable: '/Applications/NodiDB.app/Contents/MacOS/nodidb',
  error: null,
}
const token = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')

registerMock('get_agent_settings', () => status)
registerMock('set_agent_settings', (args) => {
  const p = (args ?? {}) as AgentSettingsPatch
  const enabled = p.enabled ?? status.enabled
  const port = p.port ?? status.port
  status = { ...status, ...p, enabled, running: enabled, port, url: `http://127.0.0.1:${port}/mcp`, token: enabled && !status.token ? token() : status.token }
  return status
})
registerMock('regenerate_agent_token', () => (status = { ...status, token: token() }))
registerMock('take_agent_requests', () => [])

let clients: AgentClient[] = [
  { id: 'claude-code', name: 'Claude Code', hint: 'Abre una sesión nueva para que cargue NodiDB.', installed: true, connected: false, outdated: false, configPath: '~/.claude.json' },
  { id: 'claude-desktop', name: 'Claude Desktop', hint: 'Cierra Claude del todo y vuelve a abrirlo.', installed: true, connected: false, outdated: false, configPath: '~/Library/Application Support/Claude/claude_desktop_config.json' },
  { id: 'cursor', name: 'Cursor', hint: 'Recarga Cursor.', installed: false, connected: false, outdated: false, configPath: '~/.cursor/mcp.json' },
  { id: 'vscode', name: 'VS Code', hint: 'Recarga la ventana de VS Code.', installed: false, connected: false, outdated: false, configPath: '~/Library/Application Support/Code/User/mcp.json' },
]
const setConnected = (id: string, connected: boolean) => (clients = clients.map((c) => (c.id === id ? { ...c, connected, installed: c.installed || connected } : c)))
registerMock('list_agent_clients', () => clients)
registerMock('connect_agent_client', (args) => setConnected((args as { id: string }).id, true))
registerMock('disconnect_agent_client', (args) => setConnected((args as { id: string }).id, false))
