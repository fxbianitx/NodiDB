import { create } from 'zustand'

interface ThemePickerState {
  open: boolean
  setOpen: (open: boolean) => void
}

/** Apertura del selector de tema con vista previa (lo abren el comando y el menú de la barra de título). */
export const useThemePickerStore = create<ThemePickerState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

export const openThemePicker = (): void => useThemePickerStore.getState().setOpen(true)
