import { getMock, getMockLatency } from './mockRegistry'
import { NATIVE_COMMANDS } from './nativeCommands'
import type { DbMessage } from './dbMessage'
import { backendText, common } from '@/app/i18n'

const delay = (command: string) => {
  const [min, max] = getMockLatency(command)
  return new Promise<void>((r) => setTimeout(r, min + Math.random() * (max - min)))
}

/** Dentro de la app de escritorio (Tauri) y no en el navegador. */
export const isDesktopApp = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

interface ErrorExtra {
  code?: string
  line?: number
  position?: number
  /** Guardado de varias filas: posición (en la petición) de la fila que falló. */
  row?: number
  /** Mensaje estructurado del motor, si el error viene de la base de datos. */
  db?: DbMessage
  /** Avisos que el motor emitió antes de fallar. */
  notices?: DbMessage[]
}

/** Texto de un error de Rust: si es propio de NodiDB trae su clave; si lo dice el servidor, solo `message`. */
interface BackendText {
  message: string
  key?: string
  params?: Record<string, string>
}

export class CommandError extends Error {
  readonly command: string
  readonly code?: string
  readonly line?: number
  readonly position?: number
  readonly row?: number
  readonly db?: DbMessage
  readonly notices: DbMessage[]
  constructor(command: string, message: string, extra: ErrorExtra = {}) {
    super(message)
    this.name = 'CommandError'
    this.command = command
    this.code = extra.code
    this.line = extra.line
    this.position = extra.position
    this.row = extra.row
    this.db = extra.db
    this.notices = extra.notices ?? []
  }
}

/** Error de Rust (`AppError`): llega como `{ message, key?, params?, code?, line?, position?, row?, db?, notices? }` o como texto. */
function toCommandError(command: string, e: unknown): CommandError {
  if (e && typeof e === 'object' && 'message' in e) {
    const { message, key, params, ...extra } = e as ErrorExtra & BackendText
    return new CommandError(command, backendText(key, params) ?? String(message), extra)
  }
  return new CommandError(command, typeof e === 'string' ? e : common.dataClient.errorIn(command))
}

/**
 * Única puerta hacia los datos. En la app de escritorio, los comandos ya hechos en Rust (`NATIVE_COMMANDS`)
 * van al backend; el resto y todo en el navegador se resuelven con mocks. Un motor sin driver (`NO_DRIVER`)
 * devuelve su error: nunca se muestran datos de ejemplo como si fueran reales.
 */
export async function invoke<T>(command: string, args?: object): Promise<T> {
  if (isDesktopApp() && NATIVE_COMMANDS.has(command)) {
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core')
    try {
      return await tauriInvoke<T>(command, args as Record<string, unknown> | undefined)
    } catch (e) {
      throw toCommandError(command, e)
    }
  }
  await delay(command)
  const handler = getMock(command)
  if (!handler) throw new CommandError(command, common.dataClient.noMockRegisteredFor(command))
  return (await handler(args)) as T
}
