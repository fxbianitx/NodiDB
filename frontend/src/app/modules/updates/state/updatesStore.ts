import { toast } from 'sonner'
import { create } from 'zustand'
import { hasRunningQueries, hasUnsavedChanges } from '@/app/api'
import { BLOCKED_TOAST_ID } from '../constants/updates.constants'
import { checkForUpdate, installUpdate, restartApp, type Update } from '../services/updatesService'
import type { UpdateStatus } from '../types/updates.types'
import { txt } from '../i18n'
import { describeUpdateError } from '../utils/updateError'

interface UpdatesState {
  status: UpdateStatus
  /** Busca una versión nueva. Si ya hay una búsqueda o instalación en curso, no hace nada. */
  check: () => Promise<UpdateStatus>
  /** Descarga, instala y reinicia. */
  install: () => Promise<void>
}

// El objeto del plugin no es serializable: vive fuera del estado.
let pending: Update | null = null

const busy = (s: UpdateStatus) => s.kind === 'checking' || s.kind === 'downloading' || s.kind === 'restarting'

export const useUpdatesStore = create<UpdatesState>()((set, get) => ({
  status: { kind: 'idle' },

  check: async () => {
    if (busy(get().status)) return get().status
    set({ status: { kind: 'checking' } })
    let status: UpdateStatus
    try {
      const update = await checkForUpdate()
      pending = update
      status = update
        ? { kind: 'available', version: update.version, notes: update.body, date: update.date }
        : { kind: 'upToDate', checkedAt: Date.now() }
    } catch (e) {
      status = { kind: 'error', message: describeUpdateError(e) }
    }
    set({ status })
    return status
  },

  install: async () => {
    const update = pending
    if (!update || busy(get().status)) return
    // Instalar reinicia la app: las filas sin guardar de cualquier ventana se perderían.
    if (await hasUnsavedChanges()) return void toast.warning(txt.updatesStore.saveYourRowsFirst, { id: BLOCKED_TOAST_ID })
    // Reiniciar también cortaría a medias una consulta o una exportación.
    if (await hasRunningQueries()) return void toast.warning(txt.updatesStore.waitForTheQuery, { id: BLOCKED_TOAST_ID })
    const version = update.version
    set({ status: { kind: 'downloading', version, downloaded: 0 } })
    try {
      await installUpdate(update, (downloaded, total) => set({ status: { kind: 'downloading', version, downloaded, total } }))
      set({ status: { kind: 'restarting', version } })
      await restartApp()
    } catch (e) {
      set({ status: { kind: 'error', message: describeUpdateError(e) } })
    }
  },
}))
