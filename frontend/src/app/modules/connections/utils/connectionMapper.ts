import type { ActiveConnection } from '@/app/context/connection/connection.types'
import { environmentOf } from '@/app/utils/connection'
import { getEngine } from '../engines/registry'
import type { Connection } from '../types/connection.types'

const fileName = (path: string) => path.split('/').pop() ?? path

/** Texto corto para listas: "host:puerto/base", la ruta del archivo o el proyecto. */
export function connectionAddress(c: Pick<Connection, 'engine' | 'host' | 'port' | 'database' | 'filePath' | 'params'>): string {
  const engine = getEngine(c.engine)
  if (engine.transport === 'file') return c.filePath
  if (engine.address) return engine.address(c)
  if (!engine.defaultPort) return c.host
  return `${c.host}:${c.port}${c.database ? `/${c.database}` : ''}`
}

export function toActiveConnection(c: Connection): ActiveConnection {
  const engine = getEngine(c.engine)
  const database = engine.transport === 'file' ? fileName(c.filePath) : c.database
  return { id: c.id, name: c.name, color: c.color, environment: environmentOf(c), engine: c.engine, database }
}
