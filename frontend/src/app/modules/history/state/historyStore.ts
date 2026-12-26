import { create } from 'zustand'
import type { QueryHistoryEntry } from '../types/history.types'

interface HistoryState {
  entries: QueryHistoryEntry[]
  loaded: boolean
  loading: boolean
  loadError: string | null
  setLoadError: (error: string | null) => void
  setLoading: (loading: boolean) => void
  setEntries: (entries: QueryHistoryEntry[]) => void
  prepend: (entry: QueryHistoryEntry, max: number) => void
  remove: (id: string) => void
  clear: () => void
}

export const useHistoryStore = create<HistoryState>((set) => ({
  entries: [],
  loaded: false,
  loading: false,
  loadError: null,
  setLoadError: (loadError) => set({ loadError, loading: false }),
  setLoading: (loading) => set((s) => ({ loading, loadError: loading ? null : s.loadError })),
  setEntries: (entries) => set({ entries, loaded: true, loading: false }),
  prepend: (entry, max) => set((s) => (s.loaded ? { entries: [entry, ...s.entries].slice(0, max) } : s)),
  remove: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
  clear: () => set({ entries: [] }),
}))
