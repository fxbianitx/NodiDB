import { create } from 'zustand'
import type { SaveDialogRequest, SavedQuery } from '../types/saved-query.types'

interface DialogsState {
  save: SaveDialogRequest | null
  deleting: SavedQuery | null
  moving: SavedQuery | null
  openSave: (r: SaveDialogRequest) => void
  closeSave: () => void
  askDelete: (q: SavedQuery | null) => void
  askMove: (q: SavedQuery | null) => void
}

export const useSavedDialogsStore = create<DialogsState>((set) => ({
  save: null,
  deleting: null,
  moving: null,
  openSave: (save) => set({ save }),
  closeSave: () => set({ save: null }),
  askDelete: (deleting) => set({ deleting }),
  askMove: (moving) => set({ moving }),
}))

/** API pública: abre el diálogo "Guardar consulta" desde otros módulos. */
export const openSaveQueryDialog = (request: SaveDialogRequest): void => useSavedDialogsStore.getState().openSave(request)
