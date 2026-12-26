import { useShallow } from 'zustand/react/shallow'
import { useActiveConnectionStore } from './activeConnectionStore'

/** Conexión activa global: leerla y cambiarla. */
export function useActiveConnection() {
  return useActiveConnectionStore(
    useShallow((s) => ({ active: s.active, setActive: s.setActive, clearActive: s.clearActive })),
  )
}
