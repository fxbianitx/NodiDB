import type { DbMessage } from '@/app/api'
import type { FieldKey } from '../engines/engine.types'

export type FormSection = 'general' | 'connection' | 'auth' | 'ssl' | 'ssh' | 'advanced'

/** Errores por campo: la clave es el FieldKey del registro (o 'name', 'connectTimeoutSec'…). */
export type ErrorKey = FieldKey | 'name' | 'connectTimeoutSec' | 'queryTimeoutSec'
export type FieldErrors = Partial<Record<ErrorKey, string>>

export type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; latencyMs: number; serverVersion: string }
  | { status: 'error'; message: string; error: DbMessage }
