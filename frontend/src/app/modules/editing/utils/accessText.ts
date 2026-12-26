import type { AccessReason, ConnectionAccess } from '../types/editing.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface AccessText {
  /** Texto corto (barra de estado). */
  label: string
  /** Explicación completa (descripción, aviso al intentar editar). */
  description: string
}

const REASONS: Record<AccessReason, AccessText> = {
  read_only_setting: { get label() { return common.readOnly }, get description() { return txt.accessText.theConnectionHasReadOnly } },
  read_only_server: { get label() { return txt.accessText.readOnlyServer }, get description() { return txt.accessText.theServerOnlyAcceptsReads } },
  replica: { get label() { return txt.accessText.replicaReadOnly }, get description() { return txt.accessText.theServerIsAStandby } },
  read_only_file: { get label() { return txt.accessText.readOnlyFile }, get description() { return txt.accessText.nodiDBDoesntHavePermissionTo } },
  not_a_table: { get label() { return common.view }, get description() { return txt.accessText.onlyTablesCanBeEdited } },
  no_primary_key: { get label() { return txt.accessText.noPrimaryKey }, get description() { return txt.accessText.theTableHasNoPrimary } },
  unsupported_key: { get label() { return txt.accessText.keyNotEditable }, get description() { return txt.accessText.thePrimaryKeyHasA } },
  no_privileges: { get label() { return txt.accessText.noWritePermission }, get description() { return txt.accessText.yourUserDoesntHaveUpdate } },
  unsupported: { get label() { return common.readOnly }, get description() { return txt.accessText.thisEngineDoesntSupportEditing } },
}

export const accessReasonText = (reason: AccessReason | undefined): AccessText => REASONS[reason ?? 'unsupported']

/** Lo que muestra la barra de estado para la conexión. */
export function connectionAccessText(a: ConnectionAccess): AccessText {
  if (a.writable) {
    return {
      label: txt.accessText.readAndWrite,
      description: a.user ? txt.accessText.connectedAsYouCanEdit(a.user) : txt.accessText.youCanEditRowsIn,
    }
  }
  const text = accessReasonText(a.reason)
  return { ...text, description: a.user ? txt.accessText.user(text.description, a.user) : text.description }
}
