import type { DbMessage } from '@/app/api'
import type { QueryResult } from '../types/query.types'

/** Código que pone el backend al deshacer una transacción que el script dejó abierta (`query/transactions.rs`). */
const ROLLED_BACK = 'NODIDB_ROLLED_BACK'

/** Texto del aviso, venga con los resultados o con el error; undefined si no se deshizo nada. */
export const rolledBackNotice = (results: Pick<QueryResult, 'messages'>[], notices: DbMessage[] = []): string | undefined =>
  [...results.flatMap((r) => r.messages ?? []), ...notices].find((m) => m.code === ROLLED_BACK)?.message
