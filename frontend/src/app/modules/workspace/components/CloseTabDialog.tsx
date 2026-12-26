import { Button, Dialog } from '@/app/components/ui'
import type { Tab } from '../types/tab.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'
import { tabTitle } from '../utils/tabUtils'

interface Props {
  tab: Tab | null
  /** Tabla con filas editadas sin guardar (0 en consultas). */
  unsavedRows?: number
  onSave: (tab: Tab) => void
  onDiscard: (tab: Tab) => void
  onCancel: () => void
}

export default function CloseTabDialog({ tab, unsavedRows = 0, onSave, onDiscard, onCancel }: Props) {
  const rows = unsavedRows > 0
  const description = !tab
    ? undefined
    : rows
      ? txt.closeTabDialog.unsavedRows(tabTitle(tab), unsavedRows)
      : txt.closeTabDialog.hasUnsavedChangesWhatDo(tabTitle(tab))
  return (
    <Dialog
      open={tab !== null}
      onOpenChange={(o) => !o && onCancel()}
      title={common.unsavedChanges}
      description={description}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" onClick={() => tab && onDiscard(tab)}>{rows ? txt.closeTabDialog.discardAndClose : common.discard}</Button>
          <Button size="sm" variant="primary" onClick={() => tab && onSave(tab)}>{rows ? txt.closeTabDialog.reviewChanges : common.save}</Button>
        </>
      }
    />
  )
}
