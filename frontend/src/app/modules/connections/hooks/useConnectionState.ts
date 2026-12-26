import { useConnectionsStore } from '../state/connectionsStore'

/** Estado de la sesión y ajuste «Solo lectura» de una conexión (para quien depende de ellos, como los permisos). */
export function useConnectionState(id: string | undefined) {
  const status = useConnectionsStore((s) => (id ? s.statuses[id] : undefined))
  const readOnly = useConnectionsStore((s) => s.connections.find((c) => c.id === id)?.readOnly ?? false)
  return { status, readOnly }
}
