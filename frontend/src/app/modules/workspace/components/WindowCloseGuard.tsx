import { useEffect, useState } from 'react'
import { setUnsavedChanges } from '@/app/api'
import { Button, Dialog } from '@/app/components/ui'
import { destroyWindow, guardWindowClose } from '@/app/context/window/platformWindow'
import { hasUnsaved, pendingRows, useRowEditsStore } from '@/app/modules/editing'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Al cerrar la ventana con filas editadas sin guardar, pregunta antes de perderlas. */
export default function WindowCloseGuard() {
  const [asking, setAsking] = useState(false)
  const rows = useRowEditsStore((s) => Object.values(s.tables).reduce((n, e) => n + pendingRows(e), 0))
  const tables = useRowEditsStore((s) => Object.values(s.tables).filter((e) => pendingRows(e) > 0).length)

  const unsaved = rows > 0
  useEffect(() => void setUnsavedChanges(unsaved), [unsaved])

  /** Al cancelar se vuelve a decir que hay cambios: así, si se estaba saliendo de la app, la salida se anula. */
  const cancel = () => {
    setAsking(false)
    void setUnsavedChanges(unsaved)
  }

  useEffect(() => {
    let stop: (() => void) | undefined
    let cancelled = false
    void guardWindowClose(() => hasUnsaved(), () => setAsking(true)).then((s) => (cancelled ? s() : (stop = s)))
    return () => {
      cancelled = true
      stop?.()
    }
  }, [])

  return (
    <Dialog
      open={asking}
      onOpenChange={(o) => !o && cancel()}
      title={common.unsavedChanges}
      description={txt.windowCloseGuard.unsavedRows(rows, tables)}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={cancel}>{common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={() => void destroyWindow()}>{txt.windowCloseGuard.closeWithoutSaving}</Button>
        </>
      }
    />
  )
}
