import type {
  ConnectionColor as GlobalConnectionColor,
  ConnectionEnvironment,
  DatabaseEngine,
} from '@/app/context/connection/connection.types'

export type DbEngine = DatabaseEngine
export type ConnectionColor = GlobalConnectionColor
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
export type SshAuthMethod = 'password' | 'key' | 'agent'
/** Valor de un campo del formulario. */
export type FieldValue = string | number | boolean

export interface SshConfig {
  enabled: boolean
  host: string
  port: number
  user: string
  authMethod: SshAuthMethod
  keyPath: string
}

/** Cifrado TLS/SSL. `mode` depende del motor (p. ej. verify-full en PostgreSQL, VERIFY_IDENTITY en MySQL). */
export interface SslConfig {
  mode: string
  caPath: string
  certPath: string
  keyPath: string
  /** false = aceptar certificados no verificados (autofirmados). */
  rejectUnauthorized: boolean
}

export interface Connection {
  id: string
  name: string
  engine: DbEngine
  color: ConnectionColor
  /** Falta en conexiones guardadas antes de existir el campo: ver `environmentOf`. */
  environment?: ConnectionEnvironment
  folder: string
  host: string
  port: number
  database: string
  user: string
  /** Motores de archivo (SQLite, DuckDB…). */
  filePath: string
  /** Id del método de autenticación del motor (password, aws-iam, azure-ad-password…). */
  authMethod: string
  /** Valores no secretos propios del motor o del método: `auth.<x>` y `opt.<x>`. */
  params: Record<string, FieldValue>
  /** Nombres de los secretos guardados en el llavero. El valor NUNCA se devuelve. */
  savedSecrets: string[]
  ssl: SslConfig
  ssh: SshConfig
  readOnly: boolean
  connectTimeoutSec: number
  /** 0 = sin tiempo propio: el editor usa el de Ajustes › Consultas. */
  queryTimeoutSec: number
  createdAt: string
  lastUsedAt: string | null
}

/** Estructura del formulario: la conexión más los secretos escritos (contraseñas, tokens…). */
export interface ConnectionDraft extends Omit<Connection, 'id' | 'createdAt' | 'lastUsedAt' | 'environment'> {
  id?: string
  environment: ConnectionEnvironment
  /** Secretos escritos en el formulario: password, ssh.password, ssh.passphrase, token… */
  secrets: Record<string, string>
  /** Si es false, los secretos no se guardan (se piden al conectar). */
  saveSecrets: boolean
}

export type TestConnectionResult =
  | { ok: true; latencyMs: number; serverVersion: string }
  | { ok: false; message: string; error?: unknown }
