import { describe, expect, it } from 'vitest'
import { claudeCodeCommand, httpConfig, maskToken, stdioConfig, tableLink } from './clientConfig'

const s = { url: 'http://127.0.0.1:47615/mcp', token: 'abc123def456', executable: '/Applications/NodiDB.app/Contents/MacOS/nodidb' }

describe('configuración de clientes MCP', () => {
  it('Claude Code por HTTP con la clave en la cabecera', () => {
    expect(claudeCodeCommand(s)).toBe('claude mcp add --transport http nodidb http://127.0.0.1:47615/mcp --header "Authorization: Bearer abc123def456"')
  })

  it('JSON para clientes HTTP y para el puente stdio', () => {
    expect(JSON.parse(httpConfig(s)).mcpServers.nodidb).toEqual({ type: 'http', url: s.url, headers: { Authorization: 'Bearer abc123def456' } })
    expect(JSON.parse(stdioConfig(s)).mcpServers.nodidb).toEqual({ command: s.executable, args: ['mcp'] })
  })

  it('enlace nodidb:// con filtros escapados', () => {
    expect(tableLink('Mi tienda', 'usuarios', ['edad >= 18'])).toBe('nodidb://open?connection=Mi%20tienda&table=usuarios&filter=edad%20%3E%3D%2018')
  })

  it('tapa la clave', () => {
    expect(maskToken('abc123def456')).toBe('••••••••••••def456')
    expect(maskToken('')).toBe('')
  })
})
