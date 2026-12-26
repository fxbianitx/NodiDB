import { useState } from 'react'
import { Input, Select } from '@/app/components/ui'
import { NEW_FOLDER_VALUE } from '../../constants/connection.constants'
import { common } from '@/app/i18n'

interface Props {
  value: string
  folders: string[]
  onChange: (folder: string) => void
}

export default function FolderField({ value, folders, onChange }: Props) {
  const [creating, setCreating] = useState(false)
  const options = [
    ...[...new Set([...folders, value].filter(Boolean))].map((f) => ({ value: f, label: f })),
    { value: NEW_FOLDER_VALUE, label: common.newFolderOption },
  ]
  if (creating) {
    return (
      <div className="flex gap-2">
        <Input autoFocus placeholder={common.folderName} aria-label={common.newFolder} value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => { setCreating(false); onChange(folders[0] ?? 'Local') }} className="cursor-pointer text-[length:var(--fs-ui-sm)] text-muted hover:text-text">
          {common.cancel}
        </button>
      </div>
    )
  }
  return (
    <Select
      aria-label={common.folder}
      value={value}
      options={options}
      onValueChange={(v) => {
        if (v === NEW_FOLDER_VALUE) {
          setCreating(true)
          onChange('')
        } else onChange(v)
      }}
    />
  )
}
