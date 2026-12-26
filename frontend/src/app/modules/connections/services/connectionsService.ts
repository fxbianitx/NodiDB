import { invoke } from '@/app/api'
// Importar los mocks los inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/connections.mock'
import { notifyConnectionsChanged } from '../state/connectionsSync'
import type { Connection, ConnectionDraft, TestConnectionResult } from '../types/connection.types'

/** Tras un cambio, avisa a las demás ventanas para que recarguen la lista. */
async function changing<T>(p: Promise<T>): Promise<T> {
  const result = await p
  notifyConnectionsChanged()
  return result
}

export const listConnections = () => invoke<Connection[]>('list_connections')
export const saveConnection = (draft: ConnectionDraft) => changing(invoke<Connection>('save_connection', { draft }))
/** Activa o desactiva «Solo lectura». Con la conexión abierta, el backend la reabre con el ajuste nuevo. */
export const setConnectionReadOnly = (id: string, readOnly: boolean) => changing(invoke<Connection>('set_connection_read_only', { id, readOnly }))
export const deleteConnection = (id: string) => changing(invoke<null>('delete_connection', { id }))
export const testConnection = (draft: ConnectionDraft) => invoke<TestConnectionResult>('test_connection', { draft })
/** `secrets`: los que no están en el llavero (se pidieron al conectar). `remember`: guardarlos en el llavero. */
export const connect = (id: string, secrets?: Record<string, string>, remember?: boolean) =>
  changing(invoke<Connection>('connect', { id, secrets, remember }))
/** Si la sesión sigue abierta en el backend (p. ej. tras recargar la ventana), la retoma sin pedir secretos. */
export const resumeConnection = (id: string) => invoke<Connection | null>('resume_connection', { id })
export const disconnect = (id: string) => invoke<null>('disconnect', { id })
