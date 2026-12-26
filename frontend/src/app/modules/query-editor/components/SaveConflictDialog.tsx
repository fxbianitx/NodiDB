import { Button, Dialog } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  open: boolean
  onCancel: () => void
  onSaveAsNew: () => void
  onReplace: () => void
}

/** La consulta guardada cambió en otra ventana desde que se abrió aquí: nada se pisa sin preguntar. */
export default function SaveConflictDialog({ open, onCancel, onSaveAsNew, onReplace }: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onCancel()}
      title={txt.saveConflictDialog.title}
      description={txt.saveConflictDialog.description}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" onClick={onReplace}>{txt.saveConflictDialog.replace}</Button>
          <Button size="sm" variant="primary" onClick={onSaveAsNew}>{txt.saveConflictDialog.saveAsNew}</Button>
        </>
      }
    />
  )
}
