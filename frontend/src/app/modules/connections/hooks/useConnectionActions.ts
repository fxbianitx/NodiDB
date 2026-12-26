import { environmentOf } from '@/app/utils/connection'
import { explain, toastDbError } from '@/app/modules/db-messages'
import { toast } from 'sonner'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { clearConnectionData } from '@/app/context/connection/connectionScope'
import { isOpenInOtherWindow, openAppWindow, setWindowConnectionParam, setWindowTitle } from '@/app/context/window'
import * as service from '../services/connectionsService'
import { useConnectionsStore } from '../state/connectionsStore'
import type { Connection } from '../types/connection.types'
import { duplicateDraft } from '../utils/draft'
import { toActiveConnection } from '../utils/connectionMapper'
import { forceHome, showHome, useConnectionHomeStore } from '../state/connectionHomeStore'
import { askSecrets } from '../state/secretPromptStore'
import { missingSecrets } from '../utils/missingSecrets'
import { secretName } from '../engines/fieldValues'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const store = useConnectionsStore
const activeStore = useActiveConnectionStore

/** Marca la conexión como la de esta ventana: carga su espacio de trabajo y la recuerda en la URL. */
function activate(c: Connection) {
  activeStore.getState().setActive(toActiveConnection(c))
  setWindowConnectionParam(c.id)
  void setWindowTitle(`${c.name} — NodiDB`)
}

function deactivate() {
  activeStore.getState().clearActive()
  setWindowConnectionParam(null)
  void setWindowTitle('NodiDB')
}

/** Acciones sobre conexiones: conectar (o cambiar), desconectar, abrir en otra ventana, duplicar, eliminar y mover. */
function createActions() {
  /**
   * Conecta esta ventana a `conn`. Si ya tenía otra conexión, la cierra: sus pestañas se guardan
   * con esa conexión y se cargan las de la nueva. Si `conn` está abierta en otra ventana, se trae esa al frente.
   */
  const connect = async (conn: Connection, provided: Record<string, string> = {}): Promise<boolean> => {
    const prev = activeStore.getState().active
    if (prev?.id === conn.id) return true
    if (store.getState().statuses[conn.id] === 'connecting') return false
    if (await isOpenInOtherWindow(conn.id)) {
      toast(txt.useConnectionActions.isAlreadyOpenInAnother(conn.name))
      return false
    }
    // Tras recargar la ventana la sesión sigue abierta en el backend: se retoma sin pedir la contraseña.
    const resumed = await service.resumeConnection(conn.id).catch(() => null)
    if (resumed) {
      store.getState().upsert(resumed)
      store.getState().setStatus(conn.id, 'connected')
      if (prev) {
        store.getState().setStatus(prev.id, 'disconnected')
        void service.disconnect(prev.id)
      }
      activate(resumed)
      return true
    }
    // Contraseñas que no están en el llavero: se piden ahora.
    const ask = missingSecrets(conn).filter((f) => !(secretName(f.key) in provided))
    const answer = ask.length > 0 ? await askSecrets(conn, ask) : null
    if (ask.length > 0 && !answer) return false
    const secrets = { ...provided, ...answer?.secrets }
    store.getState().setStatus(conn.id, 'connecting')
    try {
      const updated = await service.connect(conn.id, Object.keys(secrets).length ? secrets : undefined, answer?.remember)
      store.getState().upsert(updated)
      store.getState().setStatus(conn.id, 'connected')
      if (prev) {
        store.getState().setStatus(prev.id, 'disconnected')
        void service.disconnect(prev.id)
      }
      activate(updated)
      toast.success(txt.useConnectionActions.connectedTo(updated.name))
      return true
    } catch (e) {
      const m = toastDbError(e, conn.name)
      store.getState().setStatus(conn.id, 'error', `${explain(m).title}: ${m.message}`)
      return false
    }
  }

  /** Desconecta la conexión de esta ventana y vuelve a la pantalla de conexiones. */
  const disconnect = async (conn?: Connection) => {
    const active = activeStore.getState().active
    const id = conn?.id ?? active?.id
    if (!id) return
    try {
      await service.disconnect(id)
      store.getState().setStatus(id, 'disconnected')
      if (active?.id === id) {
        deactivate()
        showHome({ kind: 'edit', id })
      }
    } catch (e) {
      toastDbError(e)
    }
  }

  /** Abre la conexión en una ventana nueva (o trae al frente la ventana que ya la tiene). */
  const openInNewWindow = async (conn?: Connection) => {
    if (!conn) return void openAppWindow()
    if (activeStore.getState().active?.id === conn.id) return void toast(txt.useConnectionActions.isAlreadyOpenInThis(conn.name))
    if (await isOpenInOtherWindow(conn.id)) return
    await openAppWindow(conn.id)
  }

  const duplicate = async (conn: Connection) => {
    try {
      const copy = await service.saveConnection(duplicateDraft(conn))
      store.getState().upsert(copy)
      showHome({ kind: 'edit', id: copy.id })
      toast.success(txt.useConnectionActions.connectionDuplicated(copy.name))
    } catch (e) {
      toastDbError(e)
    }
  }

  const remove = async (conn: Connection) => {
    try {
      if (activeStore.getState().active?.id === conn.id) deactivate()
      await service.deleteConnection(conn.id)
      store.getState().remove(conn.id)
      // Pestañas, consultas y estado del explorador de esa conexión ya no sirven.
      clearConnectionData(conn.id)
      // Si se está editando otra, su formulario se queda como está.
      const { view } = useConnectionHomeStore.getState()
      if (view.kind === 'edit' && view.id === conn.id) forceHome({ kind: 'welcome' })
      toast.success(txt.useConnectionActions.connectionDeleted(conn.name))
    } catch (e) {
      toastDbError(e)
    }
  }

  const moveToFolder = async (conn: Connection, folder: string) => {
    try {
      const { createdAt, lastUsedAt, ...rest } = conn
      void createdAt
      void lastUsedAt
      const saved = await service.saveConnection({ ...rest, environment: environmentOf(conn), folder, secrets: {}, saveSecrets: true })
      store.getState().upsert(saved)
      toast.success(common.movedTo(folder))
    } catch (e) {
      toastDbError(e)
    }
  }

  const copyHost = async (conn: Connection) => {
    try {
      await navigator.clipboard.writeText(conn.host)
      toast.success(txt.useConnectionActions.hostCopied)
    } catch {
      toast.error(common.copyFailed)
    }
  }

  /** «Solo lectura» al momento (barra de estado). Devuelve si se aplicó. */
  const setReadOnly = async (id: string, readOnly: boolean): Promise<boolean> => {
    try {
      const saved = await service.setConnectionReadOnly(id, readOnly)
      store.getState().upsert(saved)
      toast.success(readOnly ? txt.useConnectionActions.readOnlyTurnedOn : txt.useConnectionActions.readOnlyTurnedOffYou)
      return true
    } catch (e) {
      toastDbError(e)
      return false
    }
  }

  return { connect, disconnect, openInNewWindow, duplicate, remove, moveToFolder, copyHost, setReadOnly }
}

/** Las acciones no dependen de React: se pueden usar desde comandos y desde componentes. */
export const connectionActions = createActions()
export const useConnectionActions = () => connectionActions
