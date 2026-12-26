import { useEffect, useState } from 'react'
import { useConnectionState } from '@/app/modules/connections'
import { getConnectionAccess } from '../services/editingService'
import type { ConnectionAccess } from '../types/editing.types'

/**
 * Permisos de escritura de la conexión (ajuste «Solo lectura», réplica, servidor o archivo de solo lectura).
 * Se vuelven a pedir al conectar o al cambiar la conexión. `null` mientras no se sabe.
 */
export function useConnectionAccess(connectionId: string | undefined, database: string | undefined): ConnectionAccess | null {
  const { status, readOnly } = useConnectionState(connectionId)
  const [state, setState] = useState<{ key: string; access: ConnectionAccess | null }>({ key: '', access: null })
  const key = JSON.stringify([connectionId, database ?? '', status ?? '', readOnly])

  useEffect(() => {
    if (!connectionId || (status && status !== 'connected')) return
    let cancelled = false
    getConnectionAccess(connectionId, database)
      .then((access) => !cancelled && setState({ key, access }))
      // Sin sesión abierta o sin driver: no se sabe (la barra no muestra nada).
      .catch(() => !cancelled && setState({ key, access: null }))
    return () => {
      cancelled = true
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  return state.key === key ? state.access : null
}
