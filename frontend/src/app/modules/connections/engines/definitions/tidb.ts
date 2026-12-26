import { explainMysqlMessage } from '../shared/messages/mysql'
import { MYSQL_INTROSPECTION } from '../shared/introspection'
import type { EngineDefinition } from '../engine.types'
import { passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { mysqlSsl } from '../shared/ssl'
import { txt } from '../../i18n'

export const tidb = (): EngineDefinition => ({
  id: 'tidb',
  name: 'TiDB',
  badge: 'TI',
  color: '#C9302C',
  category: 'cloud',
  description: txt.tidb.distributedSqlCompatibleWithMySQL,
  dialect: 'tidb',
  transport: 'network',
  defaultPort: 4000,
  connectionFields: serverFields(4000),
  auth: [passwordAuth('root')],
  ssl: { ...mysqlSsl(), defaultMode: 'verify_identity' },
  ssh: true,
  defaultSchema: (c) => c.database,
  introspection: MYSQL_INTROSPECTION,
  explainMessage: explainMysqlMessage,
  url: { schemes: ['mysql', 'tidb'], example: txt.tidb.mysqlUserRootPasswordGateway01 },
})
