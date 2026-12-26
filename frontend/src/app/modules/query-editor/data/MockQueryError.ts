import type { DbMessage } from '@/app/api'
/** Error de consulta del mock (el backend real devolverá esta misma estructura). */
export class MockQueryError extends Error {
  readonly line?: number
  readonly position?: number
  readonly code?: string
  /** Igual que el AppError de Rust: mensaje estructurado del motor. */
  readonly db: DbMessage
  constructor(message: string, code?: string, line?: number, position?: number) {
    super(message)
    this.name = 'MockQueryError'
    this.code = code
    this.line = line
    this.position = position
    this.db = { engine: 'postgres', severity: 'error', message, ...(code && { code }) }
  }
}
