import { toast } from 'sonner'
import { common } from '@/app/i18n'
import { saveQueryTab } from '@/app/modules/query-editor'
import { discardUnsaved, unsavedRows } from '@/app/modules/table-viewer'
import { useWorkspaceStore } from '../state/workspaceStore'
import CloseTabDialog from './CloseTabDialog'

/**
 * Confirmación al cerrar una pestaña con cambios. Consulta: Guardar / Descartar / Cancelar. Tabla con filas
 * editadas: Revisar (vuelve a la pestaña para guardarlas) / Descartar / Cancelar.
 */
export default function CloseTabConfirm() {
  const tab = useWorkspaceStore((s) => s.tabs.find((t) => t.id === s.closeRequest) ?? null)
  const { cancelClose, closeTab, markDirty, activateTab } = useWorkspaceStore.getState()
  const rows = tab?.kind === 'table' ? unsavedRows(tab.payload) : 0
  return (
    <CloseTabDialog
      tab={tab}
      unsavedRows={rows}
      onCancel={cancelClose}
      onDiscard={(t) => {
        if (t.kind === 'table') discardUnsaved(t.payload)
        closeTab(t.id)
      }}
      onSave={async (t) => {
        if (t.kind === 'table') {
          // Guardar filas necesita la tabla abierta (permisos, confirmación en producción): se vuelve a ella.
          activateTab(t.id)
          return cancelClose()
        }
        try {
          await saveQueryTab(t.id)
        } catch (e) {
          // No se guardó (cambió en otra ventana, ya no existe…): se vuelve a la pestaña y no se pierde nada.
          activateTab(t.id)
          cancelClose()
          return void toast.error(e instanceof Error ? e.message : common.saveFailed)
        }
        markDirty(t.id, false)
        closeTab(t.id)
      }}
    />
  )
}
