import type { EngineDefinition } from '../engine.types'
import { explainPostgresMessage } from '../shared/messages/postgres'
import { POSTGRES_INTROSPECTION } from '../shared/introspection'
import { awsIamAuth, passwordAuth } from '../shared/auth'
import { hostField, databaseField, portField } from '../shared/fields'
import { postgresSsl } from '../shared/ssl'
import { txt } from '../../i18n'

export const redshift = (): EngineDefinition => ({
  id: 'redshift',
  comingSoon: true,
  name: 'Amazon Redshift',
  badge: 'RS',
  color: '#8C4FFF',
  category: 'cloud',
  description: txt.redshift.awsDataWarehouseProvisionedOr,
  dialect: 'redshift',
  transport: 'network',
  defaultPort: 5439,
  connectionFields: [
    hostField('cluster.abc123.us-east-1.redshift.amazonaws.com'),
    portField(5439),
    databaseField({ placeholder: 'dev', required: true, help: undefined }),
  ],
  auth: [
    passwordAuth('awsuser'),
    {
      ...awsIamAuth('awsuser'),
      fields: [
        ...awsIamAuth('awsuser').fields,
        { key: 'auth.clusterId', label: txt.redshift.clusterOrWorkgroup, kind: 'text', span: 6, placeholder: txt.redshift.myCluster, help: txt.redshift.clusterIdentifierProvisionedOrWorkgroup },
      ],
    },
  ],
  ssl: { ...postgresSsl(), defaultMode: 'require' },
  ssh: true,
  defaultSchema: () => 'public',
  introspection: POSTGRES_INTROSPECTION,
  explainMessage: explainPostgresMessage,
  url: { schemes: ['redshift', 'postgres', 'postgresql'], example: txt.redshift.redshiftAwsuserPasswordClusterRegion },
})
