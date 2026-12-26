import { invoke } from '@/app/api'
// Importar el mock lo inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/editing.mock'
import type { ConnectionAccess, TableAccess, UpdateRowsRequest, UpdateRowsResult } from '../types/editing.types'

export const getConnectionAccess = (connectionId: string, database?: string) =>
  invoke<ConnectionAccess>('get_connection_access', { connectionId, database: database || null })

export const getTableAccess = (t: { connectionId: string; database: string; schema: string; table: string }) =>
  invoke<TableAccess>('get_table_access', { ...t })

export const updateRows = (connectionId: string, request: UpdateRowsRequest) =>
  invoke<UpdateRowsResult>('update_rows', { connectionId, request })
