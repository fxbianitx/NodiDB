import { matchesText } from '@/app/utils/searchText'
import type { Connection } from '../types/connection.types'
import { connectionAddress } from './connectionMapper'

export interface ConnectionGroup {
  folder: string
  connections: Connection[]
}

export function matchesQuery(c: Connection, query: string): boolean {
  return [c.name, c.host, c.database, connectionAddress(c)].some((v) => matchesText(v, query))
}

export const listFolders = (connections: Connection[], extra: string[]): string[] => [
  ...new Set([...connections.map((c) => c.folder), ...extra]),
]

/** Agrupa por carpeta; al buscar oculta las carpetas sin coincidencias. */
export function groupByFolder(connections: Connection[], extraFolders: string[], query: string): ConnectionGroup[] {
  const searching = query.trim().length > 0
  return listFolders(connections, extraFolders)
    .map((folder) => ({
      folder,
      connections: connections.filter((c) => c.folder === folder && matchesQuery(c, query)),
    }))
    .filter((g) => !searching || g.connections.length > 0)
}
