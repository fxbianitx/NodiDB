import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeLocalStorage } from '@/app/utils/deferredStorage'
import { DEFAULT_SETTINGS } from '../constants/settings.constants'
import type { AppSettings, DiagramSettings, EditorSettings, GridSettings, QuerySettings, SettingsSection, UpdateSettings } from '../types/settings.types'

interface SettingsState extends AppSettings {
  /** Última sección abierta en Ajustes (estado de interfaz; no lo borra "restablecer"). */
  lastSection: SettingsSection
  /** Marca de la última petición "abrir en tal sección" ya atendida (para no repetirla al volver a la pestaña). */
  sectionRequestAt: number
  setLastSection: (s: SettingsSection, requestAt?: number) => void
  setDensity: (d: AppSettings['density']) => void
  setUiFontSize: (n: number) => void
  setZoomLevel: (n: number) => void
  setEditor: (patch: Partial<EditorSettings>) => void
  setQueries: (patch: Partial<QuerySettings>) => void
  setGrid: (patch: Partial<GridSettings>) => void
  setDiagram: (patch: Partial<DiagramSettings>) => void
  setUpdates: (patch: Partial<UpdateSettings>) => void
  reset: () => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      lastSection: 'appearance',
      sectionRequestAt: 0,
      setLastSection: (lastSection, requestAt) => set((s) => ({ lastSection, sectionRequestAt: requestAt ?? s.sectionRequestAt })),
      setDensity: (density) => set({ density }),
      setUiFontSize: (uiFontSize) => set({ uiFontSize }),
      setZoomLevel: (zoomLevel) => set({ zoomLevel }),
      setEditor: (patch) => set((s) => ({ editor: { ...s.editor, ...patch } })),
      setQueries: (patch) => set((s) => ({ queries: { ...s.queries, ...patch } })),
      setGrid: (patch) => set((s) => ({ grid: { ...s.grid, ...patch } })),
      setDiagram: (patch) => set((s) => ({ diagram: { ...s.diagram, ...patch } })),
      setUpdates: (patch) => set((s) => ({ updates: { ...s.updates, ...patch } })),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'appname-settings',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (s) => ({ density: s.density, uiFontSize: s.uiFontSize, zoomLevel: s.zoomLevel, editor: s.editor, queries: s.queries, grid: s.grid, diagram: s.diagram, updates: s.updates, lastSection: s.lastSection, sectionRequestAt: s.sectionRequestAt }),
      // Los ajustes nuevos de versiones futuras se completan con los valores por defecto.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppSettings>
        return {
          ...current,
          ...p,
          editor: { ...current.editor, ...p.editor },
          queries: { ...current.queries, ...p.queries },
          grid: { ...current.grid, ...p.grid },
          diagram: { ...current.diagram, ...p.diagram },
          updates: { ...current.updates, ...p.updates },
        }
      },
    },
  ),
)

// Varias ventanas: si otra ventana cambia los ajustes, esta los recarga.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'appname-settings') void useSettingsStore.persist.rehydrate()
  })
}
