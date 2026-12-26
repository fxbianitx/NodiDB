import { focusThisWindow } from './platformWindow'

/**
 * Coordinación entre ventanas: una conexión solo se abre en una ventana a la vez.
 * Antes de abrir una conexión se pregunta a las demás ventanas; si alguna ya la tiene,
 * esa ventana pasa al frente y no se abre otra vez.
 */
type Message =
  /** `quiet`: solo se pregunta; la ventana que la tiene no pasa al frente. */
  | { type: 'who-has'; connectionId: string; requestId: string; quiet?: boolean }
  | { type: 'has'; requestId: string }

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nodidb-windows') : null
const WAIT_MS = 180
let currentConnection: () => string | null = () => null

/** Indica cómo saber qué conexión tiene esta ventana (se llama una vez al arrancar). */
export function initWindowRegistry(getConnectionId: () => string | null): void {
  currentConnection = getConnectionId
  if (!channel) return
  channel.onmessage = (e: MessageEvent<Message>) => {
    const msg = e.data
    if (msg.type !== 'who-has' || msg.connectionId !== currentConnection()) return
    channel.postMessage({ type: 'has', requestId: msg.requestId } satisfies Message)
    if (!msg.quiet) void focusThisWindow()
  }
}

/** true si otra ventana ya tiene abierta la conexión (y la ha traído al frente, salvo con `quiet`). */
export function isOpenInOtherWindow(connectionId: string, { quiet = false } = {}): Promise<boolean> {
  if (!channel) return Promise.resolve(false)
  const requestId = crypto.randomUUID()
  return new Promise((resolve) => {
    const listener = (e: MessageEvent<Message>) => {
      if (e.data.type === 'has' && e.data.requestId === requestId) finish(true)
    }
    const finish = (found: boolean) => {
      clearTimeout(timer)
      channel.removeEventListener('message', listener)
      resolve(found)
    }
    const timer = setTimeout(() => finish(false), WAIT_MS)
    channel.addEventListener('message', listener)
    channel.postMessage({ type: 'who-has', connectionId, requestId, quiet } satisfies Message)
  })
}
