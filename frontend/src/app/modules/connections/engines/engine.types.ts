import type { DbMessage } from '@/app/api'
import type { ConnectionDraft, DbEngine, FieldValue } from '../types/connection.types'

/** Dialecto de sql-formatter (formatear SQL) de cada motor. */
export type SqlDialect =
  | 'postgresql' | 'redshift' | 'mysql' | 'mariadb' | 'tidb' | 'transactsql' | 'plsql'
  | 'clickhouse' | 'snowflake' | 'bigquery' | 'sqlite' | 'duckdb' | 'sql'

/** Grupo en la galería de motores. */
export type EngineCategory = 'server' | 'cloud' | 'file'

/**
 * Dónde vive el valor de un campo:
 * - host, port, database, user, filePath: campos comunes de la conexión.
 * - `auth.x` / `opt.x`: parámetros del método de autenticación o del motor.
 * - `secret.x`: secreto (contraseña, token…), va al llavero.
 * - `ssh.x` / `ssl.x`: túnel SSH y cifrado.
 */
export type FieldKey =
  | 'host' | 'port' | 'database' | 'user' | 'filePath'
  | `auth.${string}` | `opt.${string}` | `secret.${string}` | `ssh.${string}` | `ssl.${string}`

export type FieldKind = 'text' | 'number' | 'password' | 'file' | 'select' | 'switch' | 'textarea'

export interface FieldOption {
  value: string
  label: string
}

/** Descripción declarativa de un campo; el formulario se dibuja a partir de esto. */
export interface FieldDef {
  key: FieldKey
  label: string
  kind: FieldKind
  required?: boolean
  placeholder?: string
  /** Texto de ayuda bajo el campo, en lenguaje sencillo. */
  help?: string
  options?: FieldOption[]
  defaultValue?: FieldValue
  /** Ancho en una rejilla de 6 columnas (por defecto 6 = fila completa). */
  span?: 2 | 3 | 4 | 6
  /** Para `file`: qué tipo de archivo se busca (cambia el texto del diálogo). */
  fileKind?: 'database' | 'key' | 'certificate' | 'credentials'
  /** Solo se muestra cuando otro campo tiene alguno de estos valores. */
  showIf?: { key: FieldKey; equals: FieldValue[] }
}

/** Método de autenticación de un motor y los campos que pide. */
export interface AuthMethod {
  id: string
  label: string
  /** Una línea que explica cuándo usarlo. */
  description: string
  fields: FieldDef[]
  /** Aún sin soporte en el backend: se lista deshabilitado como «Próximamente». */
  comingSoon?: boolean
}

/** Cifrado que admite el motor: modos y si acepta certificados propios. */
export interface SslSupport {
  modes: FieldOption[]
  defaultMode: string
  /** Modos que no cifran (se ocultan los certificados). */
  offModes: string[]
  /** Admite una autoridad (CA) propia y aceptar certificados no válidos. */
  certificates: boolean
  /** Admite presentar un certificado de cliente. */
  clientCertificate: boolean
}

/** Lo que una URL de conexión aporta al borrador. */
export type DraftPatch = Partial<Pick<ConnectionDraft, 'host' | 'port' | 'database' | 'user' | 'filePath'>> & {
  params?: Record<string, FieldValue>
  secrets?: Record<string, string>
  sslMode?: string
}

/**
 * Estrategia de un motor de base de datos. Añadir un motor = crear su archivo en
 * engines/definitions/ y registrarlo en engines/registry.ts. Nada más.
 */
export interface EngineDefinition {
  id: DbEngine
  name: string
  /** Insignia propia (2 letras, sin logos oficiales) y su color. */
  badge: string
  color: string
  category: EngineCategory
  description: string
  dialect: SqlDialect
  /** Servidor con host y puerto, o archivo local. */
  transport: 'network' | 'file'
  defaultPort?: number
  /** Campos de la sección «Conexión». */
  connectionFields: FieldDef[]
  /** Métodos de autenticación; el primero es el predeterminado. */
  auth: AuthMethod[]
  ssl?: SslSupport
  /** Admite túnel SSH. */
  ssh: boolean
  /** Opciones propias del motor (sección «Avanzado»). */
  advancedFields?: FieldDef[]
  /** La conexión apunta a una sola base (no se puede cambiar de base desde el editor). */
  singleDatabase?: boolean
  /** Esquema por defecto (explorador, diagrama). */
  defaultSchema: (c: { database: string; user: string }) => string
  /** SQL para ver la estructura y las relaciones de una tabla («Abrir en consulta»). */
  introspection?: Introspection
  /** «Consulta SELECT» de una tabla (las primeras filas). Por defecto `SELECT * FROM esquema.tabla LIMIT 100;`. */
  previewSql?: (schema: string, table: string) => string
  /** Lo que se pone delante de la sentencia en «Explicar plan»; por defecto `EXPLAIN`. false = el driver no puede pedir el plan y se oculta la opción. */
  explainPlan?: string | false
  /** Explica en lenguaje claro los errores, advertencias y avisos del motor (por código o texto). */
  explainMessage?: MessageExplainer
  /** Texto corto para listas cuando no es host:puerto/base (p. ej. el proyecto de BigQuery). */
  address?: (c: { host: string; database: string; params: Record<string, FieldValue> }) => string
  /** URL de conexión que se puede pegar para rellenar el formulario. */
  url?: { schemes: string[]; example: string }
  /** Aún sin driver en el backend: se lista como «Próximamente» y no se puede crear una conexión. */
  comingSoon?: boolean
}

/** Consultas de catálogo propias del motor. */
export interface Introspection {
  structureSql: (schema: string, table: string) => string
  relationsSql: (schema: string, table: string) => string
}

/** Explicación legible de un mensaje del motor. */
export interface ExplainedMessage {
  /** Qué pasó, en pocas palabras («La tabla no existe»). */
  title: string
  /** Por qué pasa, con los nombres concretos (tabla, columna, restricción…). */
  explanation: string
  /** Qué puede hacer el usuario. */
  suggestion?: string
}

/** Devuelve undefined si el catálogo no conoce el mensaje: se usa la explicación genérica. */
export type MessageExplainer = (m: DbMessage) => ExplainedMessage | undefined
