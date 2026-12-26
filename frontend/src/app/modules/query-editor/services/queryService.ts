import { invoke } from '@/app/api'
// Importar los mocks los inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/query.mock'
import type { QueryError, QueryEstimate, RunQueryRequest, RunQueryResponse } from '../types/query.types'
import { common } from '@/app/i18n'

/** Fallo de ejecución con la estructura de error de consulta. */
export class QueryRunError extends Error {
  readonly info: QueryError
  constructor(info: QueryError) {
    super(info.message)
    this.name = 'QueryRunError'
    this.info = info
  }
}

function toQueryError(e: unknown): QueryError {
  const err = e as Partial<QueryError> & { message?: string }
  return { message: err?.message ?? common.unknownError, line: err?.line, position: err?.position, code: err?.code, db: err?.db, notices: err?.notices }
}

/** `runId` lo genera el cliente para poder cancelar mientras la consulta está en curso. */
export async function runQuery(req: RunQueryRequest): Promise<RunQueryResponse> {
  try {
    return await invoke<RunQueryResponse>('run_query', req)
  } catch (e) {
    throw new QueryRunError(toQueryError(e))
  }
}

export const cancelQuery = (runId: string) => invoke<null>('cancel_query', { runId })

/** Plan estimado sin ejecutar (EXPLAIN): cuántas filas recorrerá sin índice. */
export const estimateQuery = (connectionId: string, database: string | undefined, sql: string) =>
  invoke<QueryEstimate | null>('estimate_query', { connectionId, database, sql })
