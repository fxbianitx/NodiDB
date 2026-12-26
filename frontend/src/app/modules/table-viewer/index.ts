import { lazy } from 'react'
// API pública del módulo table-viewer: lo único que otros módulos pueden importar.
// Página cargada bajo demanda: su código (y el de sus dependencias pesadas) no entra en el arranque.
export const TableViewerPage = lazy(() => import('./pages/TableViewerPage'))
export type { InitialFilter, TableViewerTarget, TableSubTab } from './types/table-viewer.types'
// Cambios sin guardar de una pestaña de tabla (para avisar antes de cerrarla).
export { discardUnsaved, unsavedRows, useUnsavedRows } from './utils/unsavedEdits'
