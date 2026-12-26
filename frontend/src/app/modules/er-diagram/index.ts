import { lazy } from 'react'
// API pública del módulo er-diagram: lo único que otros módulos pueden importar.
// Página cargada bajo demanda: su código (y el de sus dependencias pesadas) no entra en el arranque.
export const ErDiagramPage = lazy(() => import('./pages/ErDiagramPage'))
export type { ErTarget } from './types/er.types'
export type { ErTableRef, ErDiagramHandlers } from './hooks/useErDiagram'
export type { ErTableView } from './components/ErActionsContext'
export { default as SavedDiagramsList } from './components/SavedDiagramsList'
export type { SavedDiagram } from './types/er.types'
