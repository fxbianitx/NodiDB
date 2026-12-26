import { Button, Dialog } from '@/app/components/ui'
import { cancelLeave, forceHome, useConnectionHomeStore } from '../state/connectionHomeStore'
import { txt } from '../i18n'

/** Al salir de un formulario de conexión con cambios sin guardar. */
export default function LeaveFormDialog() {
  const { pending, guard } = useConnectionHomeStore()
  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(o) => !o && cancelLeave()}
      title={txt.leaveFormDialog.discardTheChanges}
      description={guard?.id ? txt.leaveFormDialog.hasUnsavedChanges(guard.name) : txt.leaveFormDialog.theNewConnectionIsntSaved}
      footer={
        <>
          <Button size="sm" onClick={() => pending && forceHome(pending)}>{txt.leaveFormDialog.discard}</Button>
          <Button size="sm" variant="primary" onClick={cancelLeave}>{txt.leaveFormDialog.keepEditing}</Button>
        </>
      }
    />
  )
}
