import { CommandError, type DbMessage } from '@/app/api'
import { common } from '@/app/i18n'

/** Motor ficticio para errores de la propia app (conexión de red, base local, cancelación…). */
export const APP_ENGINE = 'app'

/**
 * Cualquier error → mensaje estándar. Si viene de la base de datos trae su `db` estructurado; si no, se
 * construye con el texto y el código de NodiDB.
 */
export function toDbMessage(e: unknown, fallback = common.unknownError): DbMessage {
  if (isDbMessage(e)) return e
  if (e instanceof CommandError && e.db) return e.db
  if (e && typeof e === 'object' && 'db' in e && isDbMessage((e as { db: unknown }).db)) return (e as { db: DbMessage }).db
  const message = e instanceof Error ? e.message : typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : fallback
  const code = e && typeof e === 'object' && 'code' in e ? (e as { code?: string }).code : undefined
  return { engine: APP_ENGINE, severity: 'error', message, ...(code && { code }) }
}

export function isDbMessage(v: unknown): v is DbMessage {
  return Boolean(v && typeof v === 'object' && 'engine' in v && 'severity' in v && 'message' in v)
}
