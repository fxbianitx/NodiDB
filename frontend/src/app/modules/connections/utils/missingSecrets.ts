import type { FieldDef } from '../engines/engine.types'
import { secretName } from '../engines/fieldValues'
import type { Connection } from '../types/connection.types'
import { draftFromConnection } from './draft'
import { sectionFields } from './validation'

/**
 * Secretos que hay que pedir al conectar: los del método de autenticación y del túnel SSH
 * que no están en el llavero (la contraseña principal y los obligatorios).
 */
export function missingSecrets(c: Connection): FieldDef[] {
  const fields = sectionFields(draftFromConnection(c))
  return [...fields.auth, ...fields.ssh].filter(
    (f) => f.kind === 'password' && (f.required || f.key === 'secret.password') && !c.savedSecrets.includes(secretName(f.key)),
  )
}
