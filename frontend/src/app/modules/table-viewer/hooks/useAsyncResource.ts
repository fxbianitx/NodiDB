import { toDbMessage } from '@/app/modules/db-messages'
import { useEffect, useState } from 'react'
import type { ResourceState } from '../types/table-viewer.types'

/** Carga un recurso con estados idle/loading/ready/error; solo carga si `enabled`. */
export function useAsyncResource<T>(load: () => Promise<T>, key: string, enabled = true) {
  const [state, setState] = useState<ResourceState<T>>({ status: 'idle', data: null, error: null })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setState((s) => ({ ...s, status: 'loading', error: null }))
    load()
      .then((data) => !cancelled && setState({ status: 'ready', data, error: null }))
      .catch((e: unknown) => !cancelled && setState({ status: 'error', data: null, error: toDbMessage(e) }))
    return () => {
      cancelled = true
    }
  }, [key, enabled, nonce]) // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, reload: () => setNonce((n) => n + 1) }
}
