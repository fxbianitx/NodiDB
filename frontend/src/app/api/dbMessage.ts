/** Gravedad de un mensaje del motor. */
export type DbSeverity = 'error' | 'warning' | 'notice' | 'info'

/**
 * Mensaje estándar de una base de datos (error, advertencia o aviso). Llega así desde Rust para todos los
 * motores; el módulo db-messages lo explica con el catálogo del motor.
 */
export interface DbMessage {
  /** Motor que lo emitió (`postgres`, `sqlite`…) o `app` si es un error de NodiDB. */
  engine: string
  severity: DbSeverity
  /** SQLSTATE en PostgreSQL (`23505`), nombre del código en SQLite (`SQLITE_CONSTRAINT_UNIQUE`), o código propio. */
  code?: string
  /** Texto original del motor. */
  message: string
  detail?: string
  hint?: string
  context?: string
  schema?: string
  table?: string
  column?: string
  constraint?: string
  dataType?: string
}
