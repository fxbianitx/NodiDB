import type { EngineDefinition } from '../engine.types'
import { explainSqliteMessage } from '../shared/messages/sqlite'
import { SQLITE_INTROSPECTION } from '../shared/introspection'
import { txt } from '../../i18n'

export const libsql = (): EngineDefinition => ({
  id: 'libsql',
  name: 'libSQL / Turso',
  badge: 'LS',
  color: '#2A8C82',
  category: 'cloud',
  description: txt.libsql.sQLiteInTheCloudTurso,
  dialect: 'sqlite',
  transport: 'network',
  connectionFields: [
    { key: 'host', label: txt.libsql.databaseUrl, kind: 'text', required: true, placeholder: txt.libsql.libsqlMyDbUserTurso, span: 6 },
  ],
  auth: [
    { id: 'token', label: txt.libsql.accessToken, description: txt.libsql.databaseTokenTursoDbTokens, fields: [{ key: 'secret.token', label: 'Token', kind: 'password', required: true, span: 6 }] },
    { id: 'none', label: txt.libsql.noAuthentication, description: txt.libsql.localLibSQLServerWithoutA, fields: [] },
  ],
  ssh: false,
  singleDatabase: true,
  defaultSchema: () => 'main',
  introspection: SQLITE_INTROSPECTION,
  // `EXPLAIN` a secas da las instrucciones internas de SQLite, no el plan.
  explainPlan: 'EXPLAIN QUERY PLAN',
  explainMessage: explainSqliteMessage,
})
