import { quotePath } from '@/app/utils/sqlName'
import type { EngineDefinition } from '../engine.types'
import { azureAuths, passwordAuth } from '../shared/auth'
import { databaseField, hostField, portField } from '../shared/fields'
import { MSSQL_INTROSPECTION } from '../shared/introspection'
import { explainMssqlMessage } from '../shared/messages/mssql'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

export const mssql = (): EngineDefinition => ({
  id: 'mssql',
  name: 'SQL Server',
  badge: 'MS',
  color: '#9B1C24',
  category: 'server',
  description: txt.mssql.microsoftSqlServerAndAzure,
  dialect: 'transactsql',
  transport: 'network',
  defaultPort: 1433,
  connectionFields: [
    hostField('localhost'),
    portField(1433),
    { key: 'opt.instance', label: txt.mssql.namedInstance, kind: 'text', placeholder: 'SQLEXPRESS', span: 3, help: txt.mssql.ifSetThePortIs },
    databaseField({ placeholder: 'master', span: 3, help: undefined }),
  ],
  auth: [
    { ...passwordAuth('sa'), label: txt.mssql.sqlServerUsernameAndPassword, description: txt.mssql.sqlServersOwnLogin },
    {
      id: 'ntlm',
      label: 'Windows (NTLM)',
      description: txt.mssql.windowsDomainAccountForNow,
      fields: [
        { key: 'auth.domain', label: txt.mssql.domain, kind: 'text', required: true, placeholder: txt.mssql.company, span: 2 },
        { key: 'user', label: common.user, kind: 'text', required: true, placeholder: txt.mssql.user, span: 4 },
        { key: 'secret.password', label: common.password, kind: 'password', span: 6 },
      ],
    },
    ...azureAuths(),
  ],
  ssh: true,
  advancedFields: [
    {
      key: 'opt.encrypt', label: txt.mssql.encryptionEncrypt, kind: 'select', defaultValue: 'mandatory', span: 3,
      options: [
        { value: 'disabled', label: txt.mssql.offUnencrypted },
        { value: 'optional', label: txt.mssql.optional },
        { value: 'mandatory', label: txt.mssql.mandatory },
        { value: 'strict', label: txt.mssql.strictTds80 },
      ],
    },
    { key: 'opt.trustServerCertificate', label: txt.mssql.trustTheServerCertificate, kind: 'switch', defaultValue: false, span: 3, help: txt.mssql.turnThisOnForSelf },
    { key: 'opt.applicationIntent', label: txt.mssql.intent, kind: 'select', defaultValue: 'ReadWrite', span: 3, options: [{ value: 'ReadWrite', label: txt.mssql.readAndWrite }, { value: 'ReadOnly', label: txt.mssql.readOnlyReplica }] },
    { key: 'opt.applicationName', label: txt.mssql.applicationName, kind: 'text', defaultValue: 'NodiDB', span: 3 },
  ],
  defaultSchema: () => 'dbo',
  previewSql: (schema, table) => `SELECT TOP 100 * FROM ${quotePath([schema, table], 'mssql')};`,
  introspection: MSSQL_INTROSPECTION,
  explainMessage: explainMssqlMessage,
  url: { schemes: ['sqlserver', 'mssql'], example: txt.mssql.sqlserverSaPasswordLocalhost1433 },
})
