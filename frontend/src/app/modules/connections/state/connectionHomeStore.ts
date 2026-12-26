import { create } from 'zustand'
import type { ConnectionDraft, DbEngine } from '../types/connection.types'

/** Qué muestra la parte derecha de la pantalla de conexiones. */
export type HomeView =
  | { kind: 'welcome' }
  /** `changing`: se está cambiando de motor y se conserva lo escrito. */
  | { kind: 'gallery'; folder?: string; changing?: ConnectionDraft }
  | { kind: 'new'; engine: DbEngine; folder?: string; seedId?: string; carried?: ConnectionDraft }
  | { kind: 'edit'; id: string }

/** Formulario con cambios sin guardar: su nombre y, si la conexión ya existía, su id. */
export interface LeaveGuard {
  name: string
  id?: string
}

interface HomeState {
  view: HomeView
  guard: LeaveGuard | null
  /** A dónde se quería ir: espera a que se confirme que se pierde lo escrito. */
  pending: HomeView | null
}

export const useConnectionHomeStore = create<HomeState>(() => ({
  view: { kind: 'welcome' },
  guard: null,
  pending: null,
}))

/** Cambia de pantalla sin preguntar (se acaba de guardar o borrar, o ya se ha confirmado). */
export const forceHome = (view: HomeView): void => useConnectionHomeStore.setState({ view, guard: null, pending: null })

/** Cambia de pantalla; si el formulario abierto tiene cambios sin guardar, primero pregunta. */
export function showHome(view: HomeView): void {
  const { guard } = useConnectionHomeStore.getState()
  if (!guard) return forceHome(view)
  // Clic en la misma conexión que se está editando: no hay a dónde ir.
  if (view.kind === 'edit' && view.id === guard.id) return
  useConnectionHomeStore.setState({ pending: view })
}

export const setLeaveGuard = (guard: LeaveGuard | null): void => useConnectionHomeStore.setState({ guard })
export const cancelLeave = (): void => useConnectionHomeStore.setState({ pending: null })

interface SwitcherState {
  open: boolean
  setOpen: (open: boolean) => void
}

/** Menú «cambiar de conexión» de la barra superior (se abre también con ⌘O). */
export const useSwitcherStore = create<SwitcherState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))
