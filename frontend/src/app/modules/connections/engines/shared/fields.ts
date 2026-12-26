import type { FieldDef } from '../engine.types'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Bloques de campos reutilizables entre motores. */
export const hostField = (placeholder = 'localhost'): FieldDef => ({
  key: 'host', label: txt.fields.serverHost, kind: 'text', required: true, placeholder, span: 4,
  help: txt.fields.nameOrIpAddressOf,
})

export const portField = (port: number): FieldDef => ({
  key: 'port', label: txt.fields.port, kind: 'number', required: true, defaultValue: port, placeholder: String(port), span: 2,
})

export const databaseField = (o: Partial<FieldDef> = {}): FieldDef => ({
  key: 'database', label: txt.fields.database, kind: 'text', placeholder: txt.fields.optional, span: 6,
  help: txt.fields.ifLeftEmptyTheUsers, ...o,
})

export const userField = (placeholder = txt.unnamed.userPlaceholder): FieldDef => ({
  key: 'user', label: common.user, kind: 'text', required: true, placeholder, span: 3,
})

export const passwordField = (o: Partial<FieldDef> = {}): FieldDef => ({
  key: 'secret.password', label: common.password, kind: 'password', span: 3, ...o,
})

export const fileField = (placeholder: string, label = txt.fields.databaseFile): FieldDef => ({
  key: 'filePath', label, kind: 'file', fileKind: 'database', required: true, placeholder, span: 6,
})

/** Campos de red estándar: host + puerto + base. */
export const serverFields = (port: number, db: Partial<FieldDef> = {}): FieldDef[] => [
  hostField(), portField(port), databaseField(db),
]
