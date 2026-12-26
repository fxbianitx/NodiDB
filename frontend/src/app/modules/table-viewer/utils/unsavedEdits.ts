import { editsOf, pendingRows, useRowEditsStore } from '@/app/modules/editing'
import { tableViewKey } from '../state/tableViewStore'

/** Datos de la pestaña de tabla (su `payload`) → clave de sus cambios sin guardar. */
function keyOf(payload: Record<string, unknown> | undefined): string | null {
  const s = (k: string) => (typeof payload?.[k] === 'string' ? (payload[k] as string) : '')
  return payload && s('table') ? tableViewKey({ connectionId: s('connectionId'), database: s('database'), schema: s('schema'), table: s('table') }) : null
}

/** Filas con cambios sin guardar (editadas, nuevas o para borrar) en la tabla de esta pestaña. */
export function unsavedRows(payload: Record<string, unknown> | undefined): number {
  const key = keyOf(payload)
  return key ? pendingRows(editsOf(useRowEditsStore.getState(), key)) : 0
}

/** Igual, como hook (para marcar la pestaña). */
export function useUnsavedRows(payload: Record<string, unknown> | undefined): number {
  const key = keyOf(payload)
  return useRowEditsStore((s) => (key ? pendingRows(editsOf(s, key)) : 0))
}

/** Descarta los cambios sin guardar de la tabla de esta pestaña. */
export function discardUnsaved(payload: Record<string, unknown> | undefined): void {
  const key = keyOf(payload)
  if (key) useRowEditsStore.getState().set(key, { updates: [], inserts: [], deletes: [] })
}
