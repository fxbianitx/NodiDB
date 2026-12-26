import type { EngineDefinition } from '../engine.types'
import { DUCKDB_INTROSPECTION } from '../shared/introspection'
import { noAuth } from '../shared/auth'
import { fileField } from '../shared/fields'
import { txt } from '../../i18n'

export const duckdb = (): EngineDefinition => ({
  id: 'duckdb',
  name: 'DuckDB',
  badge: 'DK',
  color: '#8A7A00',
  category: 'file',
  description: txt.duckdb.localAnalyticsOnADuckdb,
  dialect: 'duckdb',
  transport: 'file',
  connectionFields: [fileField(txt.unnamed.duckdbPathPlaceholder)],
  auth: [noAuth()],
  ssh: false,
  singleDatabase: true,
  defaultSchema: () => 'main',
  introspection: DUCKDB_INTROSPECTION,
})
