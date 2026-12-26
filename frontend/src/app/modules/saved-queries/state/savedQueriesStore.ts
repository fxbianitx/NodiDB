import { create } from 'zustand'
import type { SavedQuery } from '../types/saved-query.types'

interface SavedState {
  queries: SavedQuery[]
  loaded: boolean
  loading: boolean
  loadError: string | null
  extraFolders: string[]
  collapsed: string[]
  search: string
  renamingId: string | null
  setLoading: (v: boolean) => void
  setLoadError: (error: string | null) => void
  setQueries: (q: SavedQuery[]) => void
  upsert: (q: SavedQuery) => void
  remove: (id: string) => void
  addFolder: (name: string) => void
  toggleFolder: (name: string) => void
  setSearch: (s: string) => void
  setRenaming: (id: string | null) => void
}

export const useSavedQueriesStore = create<SavedState>((set) => ({
  queries: [],
  loaded: false,
  loading: false,
  loadError: null,
  extraFolders: [],
  collapsed: [],
  search: '',
  renamingId: null,
  setLoading: (loading) => set((s) => ({ loading, loadError: loading ? null : s.loadError })),
  setLoadError: (loadError) => set({ loadError, loading: false }),
  setQueries: (queries) => set({ queries, loaded: true, loading: false }),
  upsert: (q) => set((s) => ({ queries: s.queries.some((x) => x.id === q.id) ? s.queries.map((x) => (x.id === q.id ? q : x)) : [...s.queries, q] })),
  remove: (id) => set((s) => ({ queries: s.queries.filter((q) => q.id !== id) })),
  addFolder: (name) => set((s) => (s.extraFolders.includes(name) ? s : { extraFolders: [...s.extraFolders, name] })),
  toggleFolder: (name) => set((s) => ({ collapsed: s.collapsed.includes(name) ? s.collapsed.filter((f) => f !== name) : [...s.collapsed, name] })),
  setSearch: (search) => set({ search }),
  setRenaming: (renamingId) => set({ renamingId }),
}))
