import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { deferredStorage } from '@/app/utils/deferredStorage'
import {
  BOTTOM_MIN_HEIGHT,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from './layout.constants'
import type { BottomTab, ViewId } from './layout.types'

interface LayoutState {
  activeView: ViewId
  sidebarVisible: boolean
  sidebarWidth: number
  bottomPanelVisible: boolean
  /** null = altura por defecto (40% del área del editor). */
  bottomPanelHeight: number | null
  bottomPanelTab: BottomTab
  /** Solo en memoria: no se persiste. */
  bottomPanelMaximized: boolean

  /** Comportamiento de la barra de actividad: si ya está activa, colapsa/expande. */
  selectView: (view: ViewId) => void
  /** Muestra la vista indicada (sin colapsar aunque ya esté activa). */
  showView: (view: ViewId) => void
  toggleSidebar: () => void
  setSidebarWidth: (width: number) => void
  toggleBottomPanel: () => void
  /** Abre el panel inferior (p. ej. al ejecutar una consulta) en la pestaña indicada. */
  showBottomPanel: (tab?: BottomTab) => void
  setBottomPanelHeight: (height: number) => void
  setBottomPanelTab: (tab: BottomTab) => void
  toggleBottomMaximized: () => void
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      activeView: 'explorer',
      sidebarVisible: true,
      sidebarWidth: SIDEBAR_DEFAULT_WIDTH,
      bottomPanelVisible: true,
      bottomPanelHeight: null,
      bottomPanelTab: 'results',
      bottomPanelMaximized: false,

      selectView: (view) =>
        set((s) =>
          s.activeView === view && s.sidebarVisible
            ? { sidebarVisible: false }
            : { activeView: view, sidebarVisible: true },
        ),
      showView: (view) => set({ activeView: view, sidebarVisible: true }),
      toggleSidebar: () => set((s) => ({ sidebarVisible: !s.sidebarVisible })),
      setSidebarWidth: (width) =>
        set({ sidebarWidth: clamp(width, SIDEBAR_MIN_WIDTH, SIDEBAR_MAX_WIDTH) }),
      toggleBottomPanel: () =>
        set((s) => ({ bottomPanelVisible: !s.bottomPanelVisible, bottomPanelMaximized: false })),
      showBottomPanel: (tab) =>
        set((s) => ({ bottomPanelVisible: true, bottomPanelTab: tab ?? s.bottomPanelTab })),
      setBottomPanelHeight: (height) =>
        set({ bottomPanelHeight: Math.max(BOTTOM_MIN_HEIGHT, height) }),
      setBottomPanelTab: (tab) => set({ bottomPanelTab: tab }),
      toggleBottomMaximized: () => set((s) => ({ bottomPanelMaximized: !s.bottomPanelMaximized })),
    }),
    {
      name: 'appname-layout',
      // Arrastrar un panel cambia el tamaño en cada fotograma: se guarda al dejar de moverlo.
      storage: createJSONStorage(() => deferredStorage),
      version: 1,
      // v1: la vista «Conexiones» ya no existe (ahora es la pantalla de inicio).
      migrate: (persisted) => {
        const p = (persisted ?? {}) as Omit<Partial<LayoutState>, 'activeView'> & { activeView?: string }
        return { ...p, activeView: p.activeView === 'connections' ? 'explorer' : p.activeView } as unknown as LayoutState
      },
      partialize: ({
        activeView,
        sidebarVisible,
        sidebarWidth,
        bottomPanelVisible,
        bottomPanelHeight,
        bottomPanelTab,
      }) => ({
        activeView,
        sidebarVisible,
        sidebarWidth,
        bottomPanelVisible,
        bottomPanelHeight,
        bottomPanelTab,
      }),
    },
  ),
)
