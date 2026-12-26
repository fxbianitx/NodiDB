import { getEngine } from '../engines/registry'
import { fieldsBySection, isSecretKey, readField, secretName } from '../engines/fieldValues'
import type { FieldDef } from '../engines/engine.types'
import type { ConnectionDraft } from '../types/connection.types'
import type { ErrorKey, FieldErrors, FormSection } from '../types/form.types'
import { sshFields, sslFields } from './commonFields'
import { txt } from '../i18n'

const required = () => txt.validation.required
const isPort = (n: number) => Number.isInteger(n) && n >= 1 && n <= 65535
const isTimeout = (n: number) => Number.isInteger(n) && n >= 1 && n <= 3600
const blank = (v: unknown) => v === undefined || String(v).trim().length === 0

function checkField(d: ConnectionDraft, f: FieldDef): string | undefined {
  const v = readField(d, f.key)
  if (f.key === 'port' || f.key === 'ssh.port') return isPort(Number(v)) ? undefined : txt.validation.portBetween1And65535
  if (!f.required || !blank(v)) return undefined
  // Un secreto ya guardado en el llavero no hace falta escribirlo otra vez.
  if (isSecretKey(f.key) && d.savedSecrets.includes(secretName(f.key))) return undefined
  return required()
}

/** Campos visibles de cada sección del formulario (también los usa la vista). */
export function sectionFields(d: ConnectionDraft): Record<Exclude<FormSection, 'general'>, FieldDef[]> {
  const engine = getEngine(d.engine)
  const s = fieldsBySection(engine, d)
  // Si el método de autenticación ya pide el certificado, no se repite en «Cifrado».
  const inAuth = new Set(s.auth.map((f) => f.key))
  return {
    connection: s.connection,
    auth: s.auth,
    ssl: engine.ssl ? sslFields(engine.ssl, d).filter((f) => !inAuth.has(f.key)) : [],
    ssh: engine.ssh ? sshFields(d) : [],
    advanced: s.advanced,
  }
}

/** Errores y la sección donde está cada uno (para llevar al usuario al primero). */
export function validateDraft(d: ConnectionDraft): { errors: FieldErrors; sections: Partial<Record<ErrorKey, FormSection>> } {
  const errors: FieldErrors = {}
  const sections: Partial<Record<ErrorKey, FormSection>> = {}
  const add = (key: ErrorKey, msg: string | undefined, section: FormSection) => {
    if (!msg || errors[key]) return
    errors[key] = msg
    sections[key] = section
  }
  add('name', blank(d.name) ? required() : undefined, 'general')
  for (const [section, fields] of Object.entries(sectionFields(d)) as [FormSection, FieldDef[]][]) {
    for (const f of fields) add(f.key, checkField(d, f), section)
  }
  add('connectTimeoutSec', isTimeout(d.connectTimeoutSec) ? undefined : txt.validation.secondsRange, 'advanced')
  add('queryTimeoutSec', d.queryTimeoutSec === 0 || isTimeout(d.queryTimeoutSec) ? undefined : txt.validation.secondsRange, 'advanced')
  return { errors, sections }
}

/** Producción sin solo lectura: se recomienda activarlo. */
export const needsReadOnlyNotice = (d: Pick<ConnectionDraft, 'environment' | 'readOnly'>): boolean => d.environment === 'production' && !d.readOnly
