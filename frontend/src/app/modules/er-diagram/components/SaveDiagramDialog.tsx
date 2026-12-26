import { useState } from 'react'
import { Button, Dialog, Field, Input } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  defaultName: string
  tableCount: number
  onCancel: () => void
  onSave: (name: string) => Promise<unknown>
}

/** Pide el nombre al guardar un diagrama (se monta solo abierto para reiniciar el estado). */
export default function SaveDiagramDialog({ defaultName, tableCount, onCancel, onSave }: Props) {
  const [name, setName] = useState(defaultName)
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const error = touched && !name.trim() ? common.nameIsRequired : undefined

  const submit = async () => {
    setTouched(true)
    if (!name.trim() || saving) return
    setSaving(true)
    try {
      await onSave(name.trim())
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onCancel()}
      title={txt.saveDiagramDialog.saveDiagram}
      footer={<><Button size="sm" onClick={onCancel}>{common.cancel}</Button><Button size="sm" variant="primary" onClick={() => void submit()} disabled={saving}>{common.save}</Button></>}
    >
      <div className="space-y-2" onKeyDown={(e) => e.key === 'Enter' && void submit()}>
        <Field label={common.nameRequired} htmlFor="er-diagram-name" error={error}>
          <Input id="er-diagram-name" autoFocus value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />
        </Field>
        <p className="text-[length:var(--fs-ui-sm)] text-muted">
          {txt.saveDiagramDialog.whatIsSaved(tableCount)}
        </p>
      </div>
    </Dialog>
  )
}
