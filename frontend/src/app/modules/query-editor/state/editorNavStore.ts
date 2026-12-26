import { create } from 'zustand'

interface NavRequest {
  tabId: string
  line: number
  column: number
  nonce: number
}

interface NavState {
  request: NavRequest | null
  go: (tabId: string, line: number, column: number) => void
}

export const useEditorNavStore = create<NavState>((set) => ({
  request: null,
  go: (tabId, line, column) => set({ request: { tabId, line, column, nonce: Date.now() } }),
}))

/** API pública: mueve el cursor del editor de una pestaña (p. ej. "Ir al error"). */
export const goToEditorPosition = (tabId: string, line: number, column: number): void =>
  useEditorNavStore.getState().go(tabId, line, column)
