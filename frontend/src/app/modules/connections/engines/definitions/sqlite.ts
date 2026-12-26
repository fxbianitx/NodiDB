import type { EngineDefinition } from '../engine.types'
import { explainSqliteMessage } from '../shared/messages/sqlite'
import { SQLITE_INTROSPECTION } from '../shared/introspection'
import { noAuth } from '../shared/auth'
import { fileField } from '../shared/fields'
import { txt } from '../../i18n'

export const sqlite = (): EngineDefinition => ({
  id: 'sqlite',
  name: 'SQLite',
  badge: 'SQ',
  color: '#56708A',
  category: 'file',
  description: txt.sqlite.aDatabaseInASingle,
  dialect: 'sqlite',
  transport: 'file',
  connectionFields: [fileField(txt.unnamed.sqlitePathPlaceholder)],
  auth: [
    noAuth(),
    { id: 'sqlcipher', comingSoon: true, label: txt.sqlite.encryptedSQLCipher, description: txt.sqlite.fileEncryptedWithSQLCipherAsks, fields: [{ key: 'secret.password', label: txt.sqlite.encryptionKey, kind: 'password', required: true, span: 6 }] },
  ],
  ssh: false,
  singleDatabase: true,
  defaultSchema: () => 'main',
  introspection: SQLITE_INTROSPECTION,
  // `EXPLAIN` a secas da las instrucciones internas de SQLite, no el plan.
  explainPlan: 'EXPLAIN QUERY PLAN',
  explainMessage: explainSqliteMessage,
})
