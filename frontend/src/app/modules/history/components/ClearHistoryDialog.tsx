import { Button, Dialog } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function ClearHistoryDialog({ open, onCancel, onConfirm }: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onCancel()}
      title={txt.clearHistoryDialog.clearHistory}
      description={txt.clearHistoryDialog.everyHistoryEntryWillBe}
      footer={
        <>
          <Button size="sm" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={onConfirm}>{txt.clearHistoryDialog.clear}</Button>
        </>
      }
    />
  )
}
