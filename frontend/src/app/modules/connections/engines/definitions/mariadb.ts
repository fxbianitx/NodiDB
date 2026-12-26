import { explainMysqlMessage } from '../shared/messages/mysql'
import { MYSQL_INTROSPECTION } from '../shared/introspection'
import type { EngineDefinition } from '../engine.types'
import { passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { mysqlSsl } from '../shared/ssl'
import { mysqlAdvanced } from './mysql'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

export const mariadb = (): EngineDefinition => ({
  id: 'mariadb',
  name: 'MariaDB',
  badge: 'MA',
  color: '#1F6F8B',
  category: 'server',
  description: txt.mariadb.communityForkOfMySQLCompatible,
  dialect: 'mariadb',
  transport: 'network',
  defaultPort: 3306,
  connectionFields: serverFields(3306),
  auth: [
    passwordAuth('root'),
    { id: 'unix-socket', label: txt.mariadb.unixSocketUnixSocket, description: txt.mariadb.signsInAsYourSystem, fields: [{ key: 'user', label: common.user, kind: 'text', required: true, span: 3, placeholder: 'root' }] },
    { id: 'ed25519', label: 'Ed25519', description: txt.mariadb.mariaDBsEd25519AuthenticationPlugin, fields: passwordAuth().fields },
  ],
  ssl: mysqlSsl(),
  ssh: true,
  advancedFields: mysqlAdvanced(),
  defaultSchema: (c) => c.database,
  introspection: MYSQL_INTROSPECTION,
  explainMessage: explainMysqlMessage,
  url: { schemes: ['mariadb', 'mysql'], example: txt.mariadb.mariadbRootPasswordLocalhost3306 },
})
