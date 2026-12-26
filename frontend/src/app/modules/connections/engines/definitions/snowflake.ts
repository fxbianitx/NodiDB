import type { EngineDefinition } from '../engine.types'
import { passwordField, userField } from '../shared/fields'
import { txt } from '../../i18n'

export const snowflake = (): EngineDefinition => ({
  id: 'snowflake',
  comingSoon: true,
  name: 'Snowflake',
  badge: 'SF',
  color: '#1E8FD1',
  category: 'cloud',
  description: txt.snowflake.cloudDataWarehouse,
  dialect: 'snowflake',
  transport: 'network',
  connectionFields: [
    { key: 'host', label: txt.snowflake.account, kind: 'text', required: true, placeholder: txt.snowflake.myorgMyaccount, span: 6, help: txt.snowflake.accountIdentifierOrganizationAccountWithout },
    { key: 'opt.warehouse', label: txt.snowflake.warehouse, kind: 'text', placeholder: 'COMPUTE_WH', span: 3 },
    { key: 'opt.role', label: txt.snowflake.role, kind: 'text', placeholder: txt.snowflake.optional, span: 3 },
    { key: 'database', label: txt.snowflake.database, kind: 'text', placeholder: txt.snowflake.optional, span: 3 },
    { key: 'opt.schema', label: txt.snowflake.schema, kind: 'text', placeholder: 'PUBLIC', span: 3 },
  ],
  auth: [
    { id: 'password', label: txt.snowflake.usernameAndPassword, description: txt.snowflake.snowflakeUserIfItHas, fields: [userField(txt.unnamed.snowflakeUserPlaceholder), passwordField()] },
    {
      id: 'key-pair', label: txt.snowflake.keyPair, description: txt.snowflake.rsaPrivateKeyRegisteredTo,
      fields: [
        userField(txt.unnamed.snowflakeUserPlaceholder),
        { key: 'auth.privateKeyPath', label: txt.snowflake.privateKeyP8, kind: 'file', fileKind: 'key', required: true, span: 3 },
        { key: 'secret.privateKeyPassphrase', label: txt.snowflake.keyPassphrase, kind: 'password', span: 6, placeholder: txt.snowflake.ifTheKeyIsEncrypted },
      ],
    },
    { id: 'externalbrowser', label: txt.snowflake.ssoBrowser, description: txt.snowflake.signInWithYourCompanys, fields: [userField('nombre@empresa.com')] },
    { id: 'oauth', label: txt.snowflake.oAuthToken, description: txt.snowflake.oAuthAccessTokenIssuedFor, fields: [{ key: 'secret.token', label: 'Token', kind: 'password', required: true, span: 6 }] },
  ],
  ssh: false,
  address: (c) => [c.host, c.database].filter(Boolean).join(' / '),
  defaultSchema: () => 'PUBLIC',
})
