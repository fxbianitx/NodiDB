import type { EngineDefinition } from '../engine.types'
import { passwordAuth } from '../shared/auth'
import { serverFields } from '../shared/fields'
import { simpleSsl } from '../shared/ssl'
import { CLICKHOUSE_INTROSPECTION } from '../shared/introspection'
import { txt } from '../../i18n'

export const clickhouse = (): EngineDefinition => ({
  id: 'clickhouse',
  name: 'ClickHouse',
  badge: 'CH',
  color: '#B8A300',
  category: 'cloud',
  description: txt.clickhouse.columnarDatabaseForAnalyticsIncludes,
  dialect: 'clickhouse',
  transport: 'network',
  defaultPort: 8123,
  connectionFields: serverFields(8123, { placeholder: 'default' }),
  auth: [
    passwordAuth('default'),
    { id: 'jwt', label: txt.clickhouse.jwtToken, description: txt.clickhouse.accessTokenClickHouseCloud, fields: [{ key: 'secret.token', label: 'Token', kind: 'password', required: true, span: 6 }] },
  ],
  ssl: { ...simpleSsl(), modes: [{ value: 'off', label: txt.clickhouse.httpUnencrypted }, { value: 'on', label: 'HTTPS' }] },
  ssh: true,
  advancedFields: [
    { key: 'opt.protocol', label: txt.clickhouse.protocol, kind: 'select', defaultValue: 'http', span: 3, options: [{ value: 'http', label: 'HTTP (8123 / 8443)' }, { value: 'native', label: txt.clickhouse.native90009440ComingSoon }] },
  ],
  defaultSchema: (c) => c.database || 'default',
  introspection: CLICKHOUSE_INTROSPECTION,
  url: { schemes: ['clickhouse', 'http', 'https'], example: txt.clickhouse.httpsDefaultPasswordAbc123Eu },
})
