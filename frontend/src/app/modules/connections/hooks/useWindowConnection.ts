import { useEffect, useState } from 'react'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { initWindowRegistry, setWindowConnectionParam, windowConnectionParam } from '@/app/context/window'
import { showHome } from '../state/connectionHomeStore'
import { useConnectionsStore } from '../state/connectionsStore'
import { onConnectionsChanged } from '../state/connectionsSync'
import { loadConnectionsOnce, reloadConnections } from './useConnections'
import { useConnectionActions } from './useConnectionActions'

/**
 * Arranque de una ventana: se inscribe en el registro de ventanas y, si la URL trae
 * `?connection=<id>` (ventana nueva o recarga), conecta directamente a esa conexión.
 * Devuelve true mientras arranca, para no mostrar la pantalla de conexiones un instante.
 */
export function useWindowConnection(): boolean {
  const [booting, setBooting] = useState(() => windowConnectionParam() !== null)
  const { connect } = useConnectionActions()

  // Otra ventana cambió las conexiones: recargar la lista.
  useEffect(() => onConnectionsChanged(() => void reloadConnections()), [])

  useEffect(() => {
    initWindowRegistry(() => useActiveConnectionStore.getState().active?.id ?? null)
    const id = windowConnectionParam()
    if (!id) return
    void (async () => {
      await loadConnectionsOnce()
      const conn = useConnectionsStore.getState().connections.find((c) => c.id === id)
      const ok = conn ? await connect(conn) : false
      if (!ok) {
        setWindowConnectionParam(null)
        if (conn) showHome({ kind: 'edit', id: conn.id })
      }
      setBooting(false)
    })()
    // Solo al arrancar la ventana.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return booting
}
