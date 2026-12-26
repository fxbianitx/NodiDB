import { create } from 'zustand'
import * as service from '../services/erDiagramService'
import type { SavedDiagram, SavedDiagramDraft } from '../types/er.types'

interface SavedDiagramsState {
  diagrams: SavedDiagram[]
  loaded: boolean
  error: string | null
  load: () => Promise<void>
  create: (draft: SavedDiagramDraft) => Promise<SavedDiagram>
  update: (id: string, patch: Partial<SavedDiagramDraft>) => Promise<SavedDiagram>
  remove: (id: string) => Promise<void>
}

const byRecent = (list: SavedDiagram[]) => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

/** Lista de diagramas guardados (la usan el panel de guardados y cada pestaña de diagrama). */
export const useSavedDiagramsStore = create<SavedDiagramsState>((set, get) => ({
  diagrams: [],
  loaded: false,
  error: null,
  load: async () => {
    try {
      set({ diagrams: await service.listSavedDiagrams(), loaded: true, error: null })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), loaded: true })
    }
  },
  create: async (draft) => {
    const d = await service.createSavedDiagram(draft)
    set({ diagrams: byRecent([...get().diagrams, d]) })
    return d
  },
  update: async (id, patch) => {
    const d = await service.updateSavedDiagram(id, patch)
    set({ diagrams: byRecent(get().diagrams.map((x) => (x.id === id ? d : x))) })
    return d
  },
  remove: async (id) => {
    await service.deleteSavedDiagram(id)
    set({ diagrams: get().diagrams.filter((x) => x.id !== id) })
  },
}))
