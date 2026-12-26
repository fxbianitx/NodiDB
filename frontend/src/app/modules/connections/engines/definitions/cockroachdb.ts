import type { EngineDefinition } from '../engine.types'
import { explainPostgresMessage } from '../shared/messages/postgres'
import { POSTGRES_INTROSPECTION } from '../shared/introspection'
import { passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { postgresSsl } from '../shared/ssl'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

export const cockroachdb = (): EngineDefinition => ({
  id: 'cockroachdb',
  name: 'CockroachDB',
  badge: 'CR',
  color: '#5B3FD9',
  category: 'cloud',
  description: txt.cockroachdb.distributedSqlCompatibleWithPostgreSQL,
  dialect: 'postgresql',
  transport: 'network',
  defaultPort: 26257,
  connectionFields: [
    ...serverFields(26257, { placeholder: 'defaultdb' }),
    { key: 'opt.cluster', label: 'Cluster (Cloud)', kind: 'text', placeholder: txt.cockroachdb.myCluster1234, span: 6, help: txt.cockroachdb.onlyForOlderServerlessClusters },
  ],
  auth: [
    passwordAuth('root'),
    {
      id: 'client-cert',
      label: txt.cockroachdb.clientCertificate,
      description: txt.cockroachdb.certificateAuthenticationNoPassword,
      fields: [
        { key: 'user', label: common.user, kind: 'text', required: true, span: 6, placeholder: 'root' },
        { key: 'ssl.certPath', label: txt.cockroachdb.certificateClientCrt, kind: 'file', fileKind: 'certificate', required: true, span: 3 },
        { key: 'ssl.keyPath', label: txt.cockroachdb.keyClientKey, kind: 'file', fileKind: 'key', required: true, span: 3 },
      ],
    },
  ],
  ssl: { ...postgresSsl(), defaultMode: 'verify-full' },
  ssh: true,
  defaultSchema: () => 'public',
  introspection: POSTGRES_INTROSPECTION,
  explainMessage: explainPostgresMessage,
  url: { schemes: ['postgres', 'postgresql', 'cockroachdb'], example: txt.cockroachdb.postgresqlUserPasswordHost26257 },
})
