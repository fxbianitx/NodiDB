import { useEffect, useState } from 'react'
import { listDatabases } from '../services/explorerService'

/** Nombres de las bases de datos de una conexión (para selectores de otros módulos). */
export function useDatabases(connectionId: string | undefined): string[] {
  const [state, setState] = useState<{ id?: string; names: string[] }>({ names: [] })

  useEffect(() => {
    if (!connectionId) return
    let cancelled = false
    listDatabases(connectionId)
      .then((list) => !cancelled && setState({ id: connectionId, names: list.map((d) => d.name) }))
      .catch(() => !cancelled && setState({ id: connectionId, names: [] }))
    return () => {
      cancelled = true
    }
  }, [connectionId])

  return state.id === connectionId ? state.names : []
}
