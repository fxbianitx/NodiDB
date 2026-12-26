import { create } from 'zustand'
import type { TableEdits } from '../types/editing.types'

const NONE: TableEdits = { updates: [], inserts: [], deletes: [] }

interface RowEditsState {
  /**
   * Cambios sin guardar por tabla (`tableViewKey`): filas editadas, nuevas y marcadas para borrar.
   * Solo en memoria: no sobreviven a cerrar la app.
   */
  tables: Record<string, TableEdits>
  /** Sustituye las partes indicadas; la tabla desaparece al quedar sin cambios. */
  set: (key: string, next: Partial<TableEdits>) => void
}

/** Filas con algún cambio (editadas + nuevas + para borrar). */
export const pendingRows = (e: TableEdits) => e.updates.length + e.inserts.length + e.deletes.length

export const useRowEditsStore = create<RowEditsState>((set) => ({
  tables: {},
  set: (key, next) =>
    set((s) => {
      const merged = { ...(s.tables[key] ?? NONE), ...next }
      const tables = { ...s.tables }
      if (pendingRows(merged)) tables[key] = merged
      else delete tables[key]
      return { tables }
    }),
}))

/** Cambios sin guardar de una tabla (objeto vacío estable si no hay). */
export const editsOf = (s: RowEditsState, key: string) => s.tables[key] ?? NONE

/** ¿Hay cambios sin guardar en alguna de estas tablas? Para avisar antes de cerrar. */
export const hasUnsaved = (keys?: string[]) => {
  const tables = useRowEditsStore.getState().tables
  return (keys ?? Object.keys(tables)).some((k) => pendingRows(tables[k] ?? NONE) > 0)
}
