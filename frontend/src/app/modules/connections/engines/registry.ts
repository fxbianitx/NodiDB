import { perLocale } from '@/app/i18n'
import type { DbEngine } from '../types/connection.types'
import type { EngineCategory, EngineDefinition } from './engine.types'
import { bigquery } from './definitions/bigquery'
import { clickhouse } from './definitions/clickhouse'
import { cockroachdb } from './definitions/cockroachdb'
import { duckdb } from './definitions/duckdb'
import { firebird } from './definitions/firebird'
import { libsql } from './definitions/libsql'
import { mariadb } from './definitions/mariadb'
import { mssql } from './definitions/mssql'
import { mysql } from './definitions/mysql'
import { oracle } from './definitions/oracle'
import { postgres } from './definitions/postgres'
import { redshift } from './definitions/redshift'
import { snowflake } from './definitions/snowflake'
import { sqlite } from './definitions/sqlite'
import { tidb } from './definitions/tidb'
import { txt } from '../i18n'

/** Registro de motores (patrón Strategy). TypeScript obliga a que estén todos. */
const DEFINITIONS: Record<DbEngine, () => EngineDefinition> = {
  postgres, mysql, mariadb, mssql, oracle, sqlite,
  cockroachdb, redshift, tidb, clickhouse, snowflake, bigquery,
  firebird, duckdb, libsql,
}

/** Las definiciones llevan textos (campos, ayudas): se construyen una vez por idioma. */
const registry = perLocale(
  () => Object.fromEntries(Object.entries(DEFINITIONS).map(([id, build]) => [id, build()])) as Record<DbEngine, EngineDefinition>,
)

export const getEngines = perLocale((): EngineDefinition[] => Object.values(registry()))

/** Motores con driver en el backend: los únicos con los que se puede crear una conexión. */
export const getAvailableEngines = perLocale((): EngineDefinition[] => getEngines().filter((e) => !e.comingSoon))

export const getEngine = (id: DbEngine): EngineDefinition => registry()[id] ?? registry().postgres

/** Motor por id sin valor por defecto (para datos que pueden traer motores desconocidos). */
export const findEngine = (id: string): EngineDefinition | undefined => (registry() as Record<string, EngineDefinition>)[id]

export const getEngineCategories = (): { id: EngineCategory; label: string }[] => [
  { id: 'server', label: txt.registry.servers },
  { id: 'cloud', label: txt.registry.cloudAndAnalytics },
  { id: 'file', label: txt.registry.localFiles },
]
