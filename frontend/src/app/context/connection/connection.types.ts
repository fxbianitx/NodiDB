export type ConnectionColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray'

/** Entorno de la conexión: decide qué se confirma y de qué se avisa antes de ejecutar. */
export type ConnectionEnvironment = 'development' | 'testing' | 'staging' | 'production'

/** Motores soportados. Cada uno se define como estrategia en modules/connections/engines/<id>.ts. */
export type DatabaseEngine =
  | 'postgres'
  | 'cockroachdb'
  | 'redshift'
  | 'mysql'
  | 'mariadb'
  | 'tidb'
  | 'mssql'
  | 'oracle'
  | 'clickhouse'
  | 'snowflake'
  | 'bigquery'
  | 'firebird'
  | 'sqlite'
  | 'duckdb'
  | 'libsql'

/** Resumen de la conexión activa de esta ventana. El detalle completo vive en el módulo connections. */
export interface ActiveConnection {
  id: string
  name: string
  color: ConnectionColor
  /** Falta en conexiones activas guardadas antes de existir el campo (se deduce del color). */
  environment?: ConnectionEnvironment
  engine: DatabaseEngine
  database: string
}
