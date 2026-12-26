import { explainMysqlMessage } from '../shared/messages/mysql'
import { MYSQL_INTROSPECTION } from '../shared/introspection'
import type { EngineDefinition, FieldDef } from '../engine.types'
import { awsIamAuth, passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { mysqlSsl } from '../shared/ssl'
import { txt } from '../../i18n'

/** Opciones comunes a la familia MySQL (MySQL, MariaDB, TiDB). */
export const mysqlAdvanced = (): FieldDef[] => [
  { key: 'opt.socketPath', label: txt.mysql.unixSocket, kind: 'text', placeholder: '/tmp/mysql.sock', span: 6, help: txt.mysql.connectsOverALocalSocket },
  { key: 'opt.charset', label: txt.mysql.characterSet, kind: 'text', defaultValue: 'utf8mb4', span: 3 },
  { key: 'opt.timezone', label: txt.mysql.timeZone, kind: 'text', defaultValue: 'local', placeholder: '+00:00', span: 3 },
]

export const mysql = (): EngineDefinition => ({
  id: 'mysql',
  name: 'MySQL',
  badge: 'MY',
  color: '#A85A14',
  category: 'server',
  description: txt.mysql.theWebsMostWidelyUsed,
  dialect: 'mysql',
  transport: 'network',
  defaultPort: 3306,
  connectionFields: serverFields(3306),
  auth: [
    passwordAuth('root'),
    awsIamAuth(),
    {
      id: 'cleartext',
      label: txt.mysql.ldapPamCleartext,
      description: txt.mysql.sendsThePasswordToThe,
      fields: passwordAuth().fields,
    },
  ],
  ssl: mysqlSsl(),
  ssh: true,
  advancedFields: mysqlAdvanced(),
  defaultSchema: (c) => c.database,
  introspection: MYSQL_INTROSPECTION,
  explainMessage: explainMysqlMessage,
  url: { schemes: ['mysql'], example: txt.mysql.mysqlRootPasswordLocalhost3306 },
})
