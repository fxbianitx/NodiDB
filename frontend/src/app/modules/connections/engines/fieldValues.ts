import type { ConnectionDraft, FieldValue, SshConfig, SslConfig } from '../types/connection.types'
import type { AuthMethod, EngineDefinition, FieldDef, FieldKey } from './engine.types'

const COMMON = ['host', 'port', 'database', 'user', 'filePath'] as const
type CommonKey = (typeof COMMON)[number]
const isCommon = (k: string): k is CommonKey => (COMMON as readonly string[]).includes(k)

/** Valor actual de un campo en el borrador (sin aplicar valores por defecto). */
export function readField(d: ConnectionDraft, key: FieldKey): FieldValue | undefined {
  if (isCommon(key)) return d[key]
  const [scope, name] = splitKey(key)
  if (scope === 'secret') return d.secrets[name] ?? ''
  if (scope === 'ssh') return d.ssh[name as keyof SshConfig]
  if (scope === 'ssl') return d.ssl[name as keyof SslConfig]
  return d.params[key]
}

/** Devuelve un borrador nuevo con el campo cambiado. */
export function writeField(d: ConnectionDraft, key: FieldKey, value: FieldValue): ConnectionDraft {
  if (isCommon(key)) return { ...d, [key]: key === 'port' ? Number(value) || 0 : String(value) }
  const [scope, name] = splitKey(key)
  if (scope === 'secret') return { ...d, secrets: { ...d.secrets, [name]: String(value) } }
  if (scope === 'ssh') return { ...d, ssh: { ...d.ssh, [name]: value } }
  if (scope === 'ssl') return { ...d, ssl: { ...d.ssl, [name]: value } }
  return { ...d, params: { ...d.params, [key]: value } }
}

const splitKey = (key: string): [string, string] => {
  const i = key.indexOf('.')
  return [key.slice(0, i), key.slice(i + 1)]
}

export const isSecretKey = (key: FieldKey): boolean => key.startsWith('secret.')
export const secretName = (key: FieldKey): string => key.slice('secret.'.length)

/** Un campo se ve si no tiene condición o si el campo del que depende tiene uno de los valores. */
export function isVisible(d: ConnectionDraft, f: FieldDef): boolean {
  if (!f.showIf) return true
  const v = readField(d, f.showIf.key)
  return f.showIf.equals.includes(v ?? '')
}

export const visibleFields = (d: ConnectionDraft, fields: FieldDef[] = []): FieldDef[] => fields.filter((f) => isVisible(d, f))

/** Primer método que ya funciona: el que se elige por defecto. */
export const defaultAuthMethod = (engine: EngineDefinition): AuthMethod =>
  engine.auth.find((m) => !m.comingSoon) ?? engine.auth[0]

export const authMethodOf = (engine: EngineDefinition, id: string): AuthMethod =>
  engine.auth.find((m) => m.id === id) ?? defaultAuthMethod(engine)

/** Valores por defecto de los parámetros del motor y del método (auth.* y opt.*). */
export function defaultParams(engine: EngineDefinition, method: AuthMethod): Record<string, FieldValue> {
  const fields = [...engine.connectionFields, ...(engine.advancedFields ?? []), ...method.fields]
  const out: Record<string, FieldValue> = {}
  for (const f of fields) if ((f.key.startsWith('opt.') || f.key.startsWith('auth.')) && f.defaultValue !== undefined) out[f.key] = f.defaultValue
  return out
}

/** Todos los campos visibles del motor en el borrador, por sección. */
export function fieldsBySection(engine: EngineDefinition, d: ConnectionDraft) {
  return {
    connection: visibleFields(d, engine.connectionFields),
    auth: visibleFields(d, authMethodOf(engine, d.authMethod).fields),
    advanced: visibleFields(d, engine.advancedFields),
  }
}
