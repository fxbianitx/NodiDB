import { toast } from 'sonner'
import { safeLocalStorage } from '@/app/utils/deferredStorage'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { focusThisWindow, isOpenInOtherWindow, openAppWindow } from '@/app/context/window'
import { connectionActions, defaultSchemaOf, getConnectionById, getEngine, loadConnectionsOnce } from '@/app/modules/connections'
import type { InitialFilter } from '@/app/modules/table-viewer'
import { openTableTab, useWorkspaceStore } from '@/app/modules/workspace'
import type { AgentRequest } from '../types/agents.types'
import { txt } from '../i18n'

/**
 * Reparto de lo que piden los agentes entre ventanas (una ventana = una conexión). La ventana principal recoge
 * las peticiones y las abre ella si tiene esa conexión (o ninguna); si la tiene otra ventana, se la pasa; si no
 * la tiene nadie, abre una ventana nueva con esa conexión. Lo que espera a otra ventana se guarda en
 * localStorage (compartido) y se avisa por BroadcastChannel.
 */
type Routed = Exclude<AgentRequest, { kind: 'notice' }>
interface Pending {
  request: Routed
  at: number
}

const PENDING_KEY = 'nodidb.agent-pending'
/** Una petición que nadie recoge en este tiempo se descarta (p. ej. la ventana nueva no llegó a conectar). */
const PENDING_TTL_MS = 5 * 60_000
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nodidb-agents') : null

function readPending(): Pending[] {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]') as Pending[]
    return Array.isArray(list) ? list.filter((p) => Date.now() - p.at < PENDING_TTL_MS) : []
  } catch {
    return []
  }
}

const writePending = (list: Pending[]) => safeLocalStorage.setItem(PENDING_KEY, JSON.stringify(list))

function addPending(request: Routed) {
  writePending([...readPending(), { request, at: Date.now() }])
}

/** Abre la petición en esta ventana (que ya tiene su conexión activa). */
export function applyRequest(r: Routed): void {
  if (r.kind === 'query') {
    useWorkspaceStore.getState().newQuery(r.connectionId, r.sql)
    return
  }
  const c = getConnectionById(r.connectionId)
  const active = useActiveConnectionStore.getState().active
  const database = r.database ?? (c && getEngine(c.engine).singleDatabase ? '' : active?.database || c?.database || '')
  const schema = r.schema || defaultSchemaOf(r.connectionId) || ''
  openTableTab({ connectionId: r.connectionId, database, schema, table: r.table }, 'data', {
    // El backend ya validó los operadores contra los del visor.
    filters: r.filters as InitialFilter['filters'],
    ...(r.where && { rawWhere: r.where }),
    at: Date.now(),
  })
}

/** Abre lo que espera a la conexión de esta ventana. */
export function applyPendingFor(connectionId: string): void {
  const all = readPending()
  const mine = all.filter((p) => p.request.connectionId === connectionId)
  if (!mine.length) return
  writePending(all.filter((p) => p.request.connectionId !== connectionId))
  mine.forEach((p) => applyRequest(p.request))
  void focusThisWindow()
}

/** Otra ventana guardó algo para una conexión: si es la de esta ventana, se abre. */
export function listenForwarded(): () => void {
  if (!channel) return () => {}
  const onMessage = (e: MessageEvent<{ connectionId?: string }>) => {
    const id = useActiveConnectionStore.getState().active?.id
    if (id && e.data.connectionId === id) applyPendingFor(id)
  }
  channel.addEventListener('message', onMessage)
  return () => channel.removeEventListener('message', onMessage)
}

/** Solo la ventana principal llama a esto. */
export async function routeRequest(r: AgentRequest): Promise<void> {
  if (r.kind === 'notice') return void toast.error(r.message)
  await loadConnectionsOnce()
  const conn = getConnectionById(r.connectionId)
  if (!conn) return void toast.error(txt.agentRouter.anAgentAskedToOpen)
  const active = useActiveConnectionStore.getState().active
  if (active?.id === conn.id) {
    applyRequest(r)
    return void focusThisWindow()
  }
  if (await isOpenInOtherWindow(conn.id)) {
    addPending(r)
    channel?.postMessage({ connectionId: conn.id })
    return
  }
  if (!active) {
    // Puede pedir la contraseña si no está en el llavero.
    void focusThisWindow()
    if (await connectionActions.connect(conn)) applyRequest(r)
    return
  }
  addPending(r)
  await openAppWindow(conn.id)
}
