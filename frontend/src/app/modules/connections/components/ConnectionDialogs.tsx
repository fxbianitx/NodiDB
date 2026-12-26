import { useConnections } from '../hooks/useConnections'
import { useConnectionDialogsStore } from '../state/connectionDialogsStore'
import DeleteConnectionDialog from './DeleteConnectionDialog'
import LeaveFormDialog from './LeaveFormDialog'
import MoveFolderDialog from './MoveFolderDialog'

/** Diálogos de confirmación del módulo: eliminar y mover a carpeta. */
export default function ConnectionDialogs() {
  const { deleting, moving, askDelete, askMove } = useConnectionDialogsStore()
  const c = useConnections()
  return (
    <>
      <DeleteConnectionDialog
        connection={deleting}
        onCancel={() => askDelete(null)}
        onConfirm={(conn) => {
          askDelete(null)
          void c.remove(conn)
        }}
      />
      <LeaveFormDialog />
      <MoveFolderDialog
        connection={moving}
        folders={c.folders}
        onCancel={() => askMove(null)}
        onConfirm={(conn, folder) => {
          askMove(null)
          void c.moveToFolder(conn, folder)
        }}
      />
    </>
  )
}
