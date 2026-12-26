import type { EngineDefinition } from '../engine.types'
import { passwordAuth } from '../shared/auth'
import { hostField, portField } from '../shared/fields'
import { FIREBIRD_INTROSPECTION } from '../shared/introspection'
import { txt } from '../../i18n'

export const firebird = (): EngineDefinition => ({
  id: 'firebird',
  name: 'Firebird',
  badge: 'FB',
  color: '#C2571A',
  category: 'server',
  description: txt.firebird.lightweightRelationalDatabaseCommonIn,
  dialect: 'sql',
  transport: 'network',
  defaultPort: 3050,
  connectionFields: [
    hostField(),
    portField(3050),
    { key: 'database', label: txt.firebird.pathOrAliasOnThe, kind: 'text', required: true, placeholder: txt.firebird.varLibFirebirdDataCompany, span: 6, help: txt.firebird.pathToTheFdbFile },
  ],
  auth: [passwordAuth('SYSDBA', [{ key: 'auth.role', label: txt.firebird.role, kind: 'text', placeholder: txt.firebird.optional, span: 6 }])],
  explainPlan: false,
  ssh: true,
  advancedFields: [
    { key: 'opt.charset', label: txt.firebird.characterSet, kind: 'text', defaultValue: 'UTF8', span: 3, help: txt.firebird.utf8Win1252Iso88591The },
  ],
  singleDatabase: true,
  defaultSchema: () => '',
  introspection: FIREBIRD_INTROSPECTION,
  // Firebird 5 no tiene esquemas: la tabla va sola.
  previewSql: (_schema, table) => `SELECT FIRST 100 * FROM "${table.replace(/"/g, '""')}";`,
})
