import { createContext, useContext } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import type { ErRelation, ErTone } from '../types/er.types'

/** Estado de resaltado de un diagrama (uno por pestaña): solo se re-pintan las tablas/aristas afectadas. */
export interface ErHighlightState {
  hoveredTable: string | null
  hoveredEdge: string | null
  selectedTable: string | null
  /** Zoom lejano: las tablas se dibujan simplificadas (ver LiteTable). */
  lite: boolean
  /** tableId → tablas conectadas directamente. */
  neighbors: Record<string, string[]>
  /** tableId → tablas a las que apunta con sus FKs (padres). */
  parents: Record<string, string[]>
  /** tableId → tablas que la referencian (hijas). */
  children: Record<string, string[]>
  setHoveredTable: (id: string | null) => void
  setHoveredEdge: (id: string | null) => void
  setSelectedTable: (id: string | null) => void
  setLite: (lite: boolean) => void
  setRelations: (relations: ErRelation[]) => void
}

export const createErHighlightStore = () =>
  createStore<ErHighlightState>((set) => ({
    hoveredTable: null,
    hoveredEdge: null,
    selectedTable: null,
    lite: false,
    neighbors: {},
    parents: {},
    children: {},
    setHoveredTable: (hoveredTable) => set({ hoveredTable }),
    setHoveredEdge: (hoveredEdge) => set({ hoveredEdge }),
    setSelectedTable: (selectedTable) => set({ selectedTable }),
    setLite: (lite) => set((s) => (s.lite === lite ? s : { lite })),
    setRelations: (relations) => {
      const neighbors: Record<string, string[]> = {}
      const parents: Record<string, string[]> = {}
      const children: Record<string, string[]> = {}
      for (const r of relations) {
        ;(neighbors[r.fromTable] ??= []).push(r.toTable)
        ;(neighbors[r.toTable] ??= []).push(r.fromTable)
        ;(parents[r.fromTable] ??= []).push(r.toTable)
        ;(children[r.toTable] ??= []).push(r.fromTable)
      }
      set({ neighbors, parents, children })
    },
  }))

export const ErHighlightContext = createContext<StoreApi<ErHighlightState> | null>(null)

export function useErHighlight<T>(selector: (s: ErHighlightState) => T): T {
  const store = useContext(ErHighlightContext)
  if (!store) throw new Error('useErHighlight debe usarse dentro de ErHighlightContext')
  return useStore(store, selector)
}

const activeTable = (s: ErHighlightState) => s.hoveredTable ?? s.selectedTable

/**
 * Tono de una tabla: la enfocada en acento; sus padres e hijas con su color;
 * si es padre e hija a la vez (referencia mutua) en acento. El resto sigue en 'normal': lo atenúa el CSS
 * del lienzo (ver highlightMode), así un cambio de resaltado no vuelve a pintar todas las tablas.
 */
export const tableTone = (s: ErHighlightState, id: string): ErTone => {
  const active = activeTable(s)
  if (!active) return 'normal'
  if (active === id) return 'focus'
  const parent = s.parents[active]?.includes(id)
  const child = s.children[active]?.includes(id)
  if (parent && child) return 'focus'
  if (parent) return 'parent'
  if (child) return 'child'
  return 'normal'
}

/** Tono de una relación: hacia un padre, hacia una hija o (autorrelación / ratón encima) acento; el resto, 'normal'. */
export const edgeTone = (s: ErHighlightState, r: ErRelation): ErTone => {
  if (s.hoveredEdge) return s.hoveredEdge === r.id ? 'focus' : 'normal'
  const active = activeTable(s)
  if (!active) return 'normal'
  if (r.fromTable === active && r.toTable === active) return 'focus'
  if (r.fromTable === active) return 'parent'
  if (r.toTable === active) return 'child'
  return 'normal'
}

/** Qué se está resaltando: una tabla (atenúa el resto de tablas y líneas), una línea (atenúa las demás) o nada. */
export const highlightMode = (s: ErHighlightState): 'table' | 'edge' | null => (s.hoveredEdge ? 'edge' : activeTable(s) ? 'table' : null)
