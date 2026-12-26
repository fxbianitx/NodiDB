import { create } from 'zustand'
import type { SelectionStats } from '../types/results.types'

interface StatsState {
  stats: SelectionStats | null
  setStats: (stats: SelectionStats | null) => void
}

/** Estadísticas de la selección del grid visible; las muestra la StatusBar. */
export const useSelectionStatsStore = create<StatsState>((set) => ({
  stats: null,
  setStats: (stats) => set({ stats }),
}))

export const useSelectionStatsValue = (): SelectionStats | null => useSelectionStatsStore((s) => s.stats)
