import { create } from 'zustand'
import type { ActiveConnection } from './connection.types'
import { setConnectionScope } from './connectionScope'

interface ActiveConnectionState {
  active: ActiveConnection | null
  setActive: (connection: ActiveConnection) => void
  clearActive: () => void
}

/** Conexión de esta ventana. Al cambiarla, los stores por conexión cargan su propio estado. */
export const useActiveConnectionStore = create<ActiveConnectionState>((set) => ({
  active: null,
  setActive: (active) => {
    setConnectionScope(active.id)
    set({ active })
  },
  clearActive: () => {
    setConnectionScope(null)
    set({ active: null })
  },
}))
