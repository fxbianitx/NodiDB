import type { EngineDefinition } from '../engine.types'
import { explainPostgresMessage } from '../shared/messages/postgres'
import { POSTGRES_INTROSPECTION } from '../shared/introspection'
import { awsIamAuth, azureAuths, kerberosAuth, passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { postgresSsl } from '../shared/ssl'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

export const postgres = (): EngineDefinition => ({
  id: 'postgres',
  name: 'PostgreSQL',
  badge: 'PG',
  color: '#2F6FAE',
  category: 'server',
  description: txt.postgres.openSourceRelationalDatabaseAlso,
  dialect: 'postgresql',
  transport: 'network',
  defaultPort: 5432,
  connectionFields: serverFields(5432, { placeholder: 'postgres' }),
  auth: [
    passwordAuth('postgres'),
    awsIamAuth(),
    azureAuths()[0],
    azureAuths()[2],
    kerberosAuth(),
    { id: 'pgpass', label: txt.postgres.pgpassFile, description: txt.postgres.readsThePasswordFromPgpass, fields: [{ key: 'user', label: common.user, kind: 'text', required: true, span: 3, placeholder: 'postgres' }] },
  ],
  ssl: postgresSsl(),
  ssh: true,
  advancedFields: [
    { key: 'opt.applicationName', label: txt.postgres.applicationName, kind: 'text', defaultValue: 'NodiDB', span: 3, help: txt.postgres.shownInPgStatActivity },
    { key: 'opt.searchPath', label: 'search_path', kind: 'text', placeholder: 'public', span: 3 },
  ],
  defaultSchema: () => 'public',
  introspection: POSTGRES_INTROSPECTION,
  explainMessage: explainPostgresMessage,
  url: { schemes: ['postgres', 'postgresql'], example: txt.postgres.postgresqlUserPasswordLocalhost5432 },
})
