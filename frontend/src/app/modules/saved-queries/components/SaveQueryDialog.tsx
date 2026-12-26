import { useState } from 'react'
import { Button, Checkbox, Dialog, Field, Input, Select } from '@/app/components/ui'
import { DEFAULT_FOLDER, NEW_FOLDER_VALUE } from '../constants/saved.constants'
import type { SaveDialogRequest, SavedQueryDraft } from '../types/saved-query.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  request: SaveDialogRequest
  folders: string[]
  onCancel: () => void
  onSave: (draft: SavedQueryDraft) => void
}

/** Formulario Guardar consulta (se monta solo abierto para reiniciar el estado). */
export default function SaveQueryDialog({ request, folders, onCancel, onSave }: Props) {
  const [name, setName] = useState(request.defaultName ?? '')
  const [description, setDescription] = useState('')
  const [folder, setFolder] = useState(folders[0] ?? DEFAULT_FOLDER)
  const [newFolder, setNewFolder] = useState('')
  const [associate, setAssociate] = useState(Boolean(request.connectionId))
  const [touched, setTouched] = useState(false)
  const creating = folder === NEW_FOLDER_VALUE
  const folderName = creating ? newFolder.trim() : folder
  const error = touched && !name.trim() ? common.nameIsRequired : undefined

  const submit = () => {
    setTouched(true)
    if (!name.trim() || !folderName) return
    onSave({ name: name.trim(), description: description.trim() || undefined, sql: request.sql, folder: folderName, connectionId: associate ? request.connectionId : undefined })
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onCancel()}
      title={txt.saveQueryDialog.saveQuery}
      footer={<><Button size="sm" onClick={onCancel}>{common.cancel}</Button><Button size="sm" variant="primary" onClick={submit}>{common.save}</Button></>}
    >
      <div className="space-y-3" onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && submit()}>
        <Field label={common.nameRequired} htmlFor="sq-name" error={error}>
          <Input id="sq-name" autoFocus value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={txt.saveQueryDialog.description} htmlFor="sq-desc">
          <Input id="sq-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={common.folder}>
          <Select aria-label={common.folder} value={folder} onValueChange={setFolder} options={[...new Set([...folders, DEFAULT_FOLDER])].map((f) => ({ value: f, label: f })).concat([{ value: NEW_FOLDER_VALUE, label: common.newFolderOption }])} />
          {creating && <Input autoFocus className="mt-1.5" aria-label={common.newFolder} placeholder={common.folderName} value={newFolder} onChange={(e) => setNewFolder(e.target.value)} />}
        </Field>
        <Checkbox label={request.connectionName ? txt.saveQueryDialog.linkToTheCurrentConnection(request.connectionName) : txt.saveQueryDialog.linkToTheCurrentConnection2} disabled={!request.connectionId} checked={associate} onCheckedChange={(v) => setAssociate(v === true)} />
      </div>
    </Dialog>
  )
}
