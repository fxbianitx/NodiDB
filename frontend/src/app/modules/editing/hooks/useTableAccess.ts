import { useEffect, useState } from 'react'
import { useConnectionState } from '@/app/modules/connections'
import { getTableAccess } from '../services/editingService'
import type { TableAccess } from '../types/editing.types'

interface Target {
  connectionId: string
  database: string
  schema: string
  table: string
}

/** ¿Se pueden editar las filas de la tabla? Se vuelve a preguntar al recargar (`nonce`) o al reconectar. */
export function useTableAccess(target: Target, enabled: boolean, nonce = 0): TableAccess | null {
  const { status, readOnly } = useConnectionState(target.connectionId)
  const [state, setState] = useState<{ key: string; access: TableAccess | null }>({ key: '', access: null })
  const key = JSON.stringify([target.connectionId, target.database, target.schema, target.table, status ?? '', readOnly, nonce])

  useEffect(() => {
    if (!enabled || (status && status !== 'connected')) return
    let cancelled = false
    getTableAccess(target)
      .then((access) => !cancelled && setState({ key, access }))
      // Si no se puede saber, la tabla queda de solo lectura (nunca se edita a ciegas).
      .catch(() => !cancelled && setState({ key, access: { editable: false, reason: 'unsupported', keyColumns: [], readOnlyColumns: [], columns: [], canInsert: false, canDelete: false } }))
    return () => {
      cancelled = true
    }
  }, [key, enabled]) // eslint-disable-line react-hooks/exhaustive-deps

  return state.key === key ? state.access : null
}
