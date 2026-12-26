import { Folder } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/app/components/ui'
import { common } from '@/app/i18n'

interface Props {
  onSubmit: (name: string) => void
  onCancel: () => void
}

export default function NewFolderInput({ onSubmit, onCancel }: Props) {
  const [name, setName] = useState('')
  const submit = () => (name.trim() ? onSubmit(name.trim()) : onCancel())
  return (
    <div className="flex items-center gap-1.5 px-2 py-1">
      <Folder size={13} className="shrink-0 text-muted" />
      <Input
        autoFocus
        size="sm"
        placeholder={common.folderName}
        aria-label={common.folderName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={submit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') onCancel()
        }}
      />
    </div>
  )
}
