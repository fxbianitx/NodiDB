import { create } from 'zustand'
import type { Connection } from '../types/connection.types'

interface DialogsState {
  deleting: Connection | null
  moving: Connection | null
  askDelete: (c: Connection | null) => void
  askMove: (c: Connection | null) => void
}

/** Diálogos de confirmación del módulo (eliminar y mover a carpeta). */
export const useConnectionDialogsStore = create<DialogsState>((set) => ({
  deleting: null,
  moving: null,
  askDelete: (deleting) => set({ deleting }),
  askMove: (moving) => set({ moving }),
}))
