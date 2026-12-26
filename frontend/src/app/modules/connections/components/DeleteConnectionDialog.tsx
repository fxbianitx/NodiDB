import { useEffect, useState } from 'react'
import { isOpenInOtherWindow } from '@/app/context/window'
import { Button, Dialog } from '@/app/components/ui'
import type { Connection } from '../types/connection.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  connection: Connection | null
  onCancel: () => void
  onConfirm: (c: Connection) => void
}

export default function DeleteConnectionDialog({ connection, onCancel, onConfirm }: Props) {
  /** Id de la conexión que se sabe abierta en otra ventana: al eliminarla, ahí se cierra. */
  const [openElsewhere, setOpenElsewhere] = useState<string | null>(null)
  const id = connection?.id
  useEffect(() => {
    if (id) void isOpenInOtherWindow(id, { quiet: true }).then((open) => open && setOpenElsewhere(id))
  }, [id])
  return (
    <Dialog
      open={connection !== null}
      onOpenChange={(o) => !o && onCancel()}
      title={txt.deleteConnectionDialog.deleteConnection}
      description={connection ? txt.deleteConnectionDialog.deleteThisCantBeUndone(connection.name) : undefined}
      footer={
        <>
          <Button size="sm" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={() => connection && onConfirm(connection)}>{common.delete}</Button>
        </>
      }
    >
      {connection && openElsewhere === id && <p className="text-[length:var(--fs-ui-sm)] text-warning">{txt.deleteConnectionDialog.itsOpenInAnotherWindow}</p>}
    </Dialog>
  )
}
