import { toDbMessage } from '@/app/modules/db-messages'
import { useState } from 'react'
import { testConnection } from '../services/connectionsService'
import type { ConnectionDraft } from '../types/connection.types'
import type { TestState } from '../types/form.types'

const failed = (e: unknown): TestState => {
  const error = toDbMessage(e)
  return { status: 'error', message: error.message, error }
}

/** Estado de la prueba de conexión: idle / testing / success / error. */
export function useConnectionTest() {
  const [state, setState] = useState<TestState>({ status: 'idle' })

  const run = async (draft: ConnectionDraft) => {
    setState({ status: 'testing' })
    try {
      const r = await testConnection(draft)
      setState(r.ok ? { status: 'success', latencyMs: r.latencyMs, serverVersion: r.serverVersion } : failed(r.error ?? r.message))
    } catch (e) {
      setState(failed(e))
    }
  }

  return { state, run, reset: () => setState({ status: 'idle' }) }
}
