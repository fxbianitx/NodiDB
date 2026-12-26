import { createContext, useContext } from 'react'

export type ErTableView = 'data' | 'structure'

/** Acciones que las tablas del lienzo pueden disparar (las resuelve el diagrama). */
export interface ErActions {
  openTable: (tableId: string, view: ErTableView) => void
  newSelect: (tableId: string) => void
  focusOn: (tableId: string) => void
  toggleExpanded: (tableId: string) => void
  /** Solo en diagramas guardados. */
  removeTable?: (tableId: string) => void
  addRelated?: (tableId: string) => void
}

export const ErActionsContext = createContext<ErActions | null>(null)

export function useErActions(): ErActions {
  const ctx = useContext(ErActionsContext)
  if (!ctx) throw new Error('useErActions debe usarse dentro de ErActionsContext')
  return ctx
}
