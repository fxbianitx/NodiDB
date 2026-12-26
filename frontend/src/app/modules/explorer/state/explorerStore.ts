import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { connectionScopedStorage, registerConnectionScopedStore } from '@/app/context/connection/connectionScope'
import type { TreeState } from '../types/tree.types'
import { emptyTree } from '../utils/treeState'

interface ExplorerState {
  trees: Record<string, TreeState>
  /** Nodos expandidos por conexión (persistido). */
  expanded: Record<string, string[]>
  /** Base de datos elegida por conexión (persistido). */
  savedDatabase: Record<string, string>
  /** Esquema elegido por conexión y base de datos (clave `conexión|base`, persistido). */
  savedSchema: Record<string, string>
  filterVisible: boolean
  query: string

  updateTree: (connectionId: string, fn: (t: TreeState) => TreeState) => void
  resetTree: (connectionId: string) => void
  setExpanded: (connectionId: string, ids: string[]) => void
  setSavedDatabase: (connectionId: string, db: string) => void
  setSavedSchema: (key: string, schema: string) => void
  setQuery: (q: string) => void
  toggleFilter: () => void
}

export const useExplorerStore = create<ExplorerState>()(
  persist(
    (set) => ({
      trees: {},
      expanded: {},
      savedDatabase: {},
      savedSchema: {},
      filterVisible: true,
      query: '',

      updateTree: (id, fn) => set((s) => ({ trees: { ...s.trees, [id]: fn(s.trees[id] ?? emptyTree()) } })),
      resetTree: (id) => set((s) => ({ trees: { ...s.trees, [id]: emptyTree() } })),
      setExpanded: (id, ids) => set((s) => ({ expanded: { ...s.expanded, [id]: ids } })),
      setSavedDatabase: (id, db) => set((s) => ({ savedDatabase: { ...s.savedDatabase, [id]: db } })),
      setSavedSchema: (key, schema) => set((s) => ({ savedSchema: { ...s.savedSchema, [key]: schema } })),
      setQuery: (query) => set({ query }),
      toggleFilter: () => set((s) => ({ filterVisible: !s.filterVisible, query: s.filterVisible ? '' : s.query })),
    }),
    {
      name: 'appname-explorer',
      storage: connectionScopedStorage,
      partialize: (s) => ({ expanded: s.expanded, savedDatabase: s.savedDatabase, savedSchema: s.savedSchema }),
    },
  ),
)

// Lo guardado antes ya iba por conexión dentro de cada mapa: se reutiliza tal cual.
registerConnectionScopedStore(useExplorerStore, (legacy) => legacy)
