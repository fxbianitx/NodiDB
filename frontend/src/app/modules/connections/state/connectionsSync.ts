/**
 * Aviso entre ventanas: cuando una ventana guarda, borra o conecta una conexión,
 * las demás recargan su lista (nombre, color, carpeta, recientes…).
 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nodidb-connections') : null

export const notifyConnectionsChanged = (): void => channel?.postMessage('changed')

export function onConnectionsChanged(listener: () => void): () => void {
  if (!channel) return () => {}
  const handler = () => listener()
  channel.addEventListener('message', handler)
  return () => channel.removeEventListener('message', handler)
}
