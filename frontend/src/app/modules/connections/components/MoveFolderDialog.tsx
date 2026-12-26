import { useState } from 'react'
import { Button, Dialog, Field, Input, Select } from '@/app/components/ui'
import { NEW_FOLDER_VALUE } from '../constants/connection.constants'
import type { Connection } from '../types/connection.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  connection: Connection | null
  folders: string[]
  onCancel: () => void
  onConfirm: (c: Connection, folder: string) => void
}

function MoveForm({ connection, folders, onCancel, onConfirm }: Props & { connection: Connection }) {
  const [choice, setChoice] = useState(connection.folder)
  const [custom, setCustom] = useState('')
  const creating = choice === NEW_FOLDER_VALUE
  const target = creating ? custom.trim() : choice
  const options = [...folders.map((f) => ({ value: f, label: f })), { value: NEW_FOLDER_VALUE, label: common.newFolderOption }]
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onCancel()}
      title={common.moveToFolder}
      footer={
        <>
          <Button size="sm" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" variant="primary" disabled={!target} onClick={() => onConfirm(connection, target)}>{common.move}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={txt.moveFolderDialog.folderFor(connection.name)}>
          <Select aria-label={common.folder} value={choice} options={options} onValueChange={setChoice} />
        </Field>
        {creating && <Input autoFocus placeholder={common.folderName} aria-label={common.newFolder} value={custom} onChange={(e) => setCustom(e.target.value)} />}
      </div>
    </Dialog>
  )
}

export default function MoveFolderDialog(props: Props) {
  return props.connection ? <MoveForm {...props} connection={props.connection} /> : null
}
