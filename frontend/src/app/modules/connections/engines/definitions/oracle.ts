import type { EngineDefinition } from '../engine.types'
import { kerberosAuth, passwordAuth } from '../shared/auth'
import { hostField, portField } from '../shared/fields'
import { txt } from '../../i18n'

const byMode = (mode: string) => ({ key: 'opt.connectBy' as const, equals: [mode] })

export const oracle = (): EngineDefinition => ({
  id: 'oracle',
  comingSoon: true,
  name: 'Oracle',
  badge: 'OR',
  color: '#C74634',
  category: 'server',
  description: txt.oracle.oracleDatabaseIncludingAutonomousDatabase,
  dialect: 'plsql',
  transport: 'network',
  defaultPort: 1521,
  connectionFields: [
    {
      key: 'opt.connectBy', label: txt.oracle.connectUsing, kind: 'select', defaultValue: 'service', span: 6,
      options: [
        { value: 'service', label: txt.oracle.hostAndServiceName },
        { value: 'sid', label: txt.oracle.hostAndSid },
        { value: 'tns', label: txt.oracle.tnsAliasTnsnamesOra },
        { value: 'descriptor', label: txt.oracle.fullConnectionString },
      ],
    },
    { ...hostField(), showIf: byMode('service') },
    { ...portField(1521), showIf: byMode('service') },
    { key: 'database', label: txt.oracle.serviceName, kind: 'text', required: true, placeholder: 'ORCLPDB1', span: 6, showIf: byMode('service') },
    { ...hostField(), showIf: byMode('sid') },
    { ...portField(1521), showIf: byMode('sid') },
    { key: 'opt.sid', label: 'SID', kind: 'text', required: true, placeholder: 'ORCL', span: 6, showIf: byMode('sid') },
    { key: 'opt.tnsAdmin', label: txt.oracle.tnsnamesOraFolder, kind: 'file', fileKind: 'credentials', placeholder: '~/oracle/network/admin', span: 6, showIf: byMode('tns'), help: txt.oracle.theFolderOfAnAutonomous },
    { key: 'opt.tnsAlias', label: txt.oracle.alias, kind: 'text', required: true, placeholder: 'midb_high', span: 6, showIf: byMode('tns') },
    { key: 'opt.descriptor', label: txt.oracle.connectionString, kind: 'textarea', required: true, placeholder: '(DESCRIPTION=(ADDRESS=(PROTOCOL=TCPS)(HOST=…)(PORT=1522))(CONNECT_DATA=(SERVICE_NAME=…)))', span: 6, showIf: byMode('descriptor') },
  ],
  auth: [
    passwordAuth('system', [
      { key: 'auth.role', label: txt.oracle.role, kind: 'select', defaultValue: 'default', span: 6, options: [{ value: 'default', label: txt.oracle.normal }, { value: 'sysdba', label: 'SYSDBA' }, { value: 'sysoper', label: 'SYSOPER' }] },
    ]),
    { id: 'os', label: txt.oracle.operatingSystemExternal, description: txt.oracle.usesTheSystemUserOr, fields: [] },
    kerberosAuth(),
  ],
  ssh: true,
  advancedFields: [
    { key: 'opt.thickMode', label: txt.oracle.useOracleInstantClientThick, kind: 'switch', defaultValue: false, span: 6, help: txt.oracle.onlyForOlderFeaturesOr },
  ],
  defaultSchema: (c) => c.user.toUpperCase(),
  url: { schemes: ['oracle'], example: txt.oracle.oracleSystemPasswordLocalhost1521 },
})
