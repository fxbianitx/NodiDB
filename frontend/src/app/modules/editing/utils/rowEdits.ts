import { cellToText, NEW_DEFAULT, NEW_REQUIRED } from '@/app/modules/results'
import type { ColumnMeta } from '@/app/modules/query-editor'
import type { ColumnEdit, NewRow, RowDelete, RowEdit, TableEdits, UpdateRowsRequest } from '../types/editing.types'

/** Igualdad de valores como los muestra la tabla (objetos JSON por contenido). */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a as object)
  const kb = Object.keys(b as object)
  return ka.length === kb.length && ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const indexOf = (columns: ColumnMeta[], name: string) => columns.findIndex((c) => c.name === name)

/** Valores de la clave de una fila. */
export function keyOf(row: unknown[], columns: ColumnMeta[], keyColumns: string[]): Record<string, unknown> {
  return Object.fromEntries(keyColumns.map((k) => [k, row[indexOf(columns, k)]]))
}

/** ¿Es esta la fila de la edición? Por su clave original, no por su posición en la página. */
export function matchesKey(row: unknown[], columns: ColumnMeta[], key: Record<string, unknown>): boolean {
  return Object.entries(key).every(([k, v]) => {
    const i = indexOf(columns, k)
    return i >= 0 && sameValue(row[i], v)
  })
}

/** Posición de la fila editada en la página actual (-1 si no está). */
export function editedRowIndex(edit: RowEdit | null, rows: unknown[][], columns: ColumnMeta[]): number {
  return edit ? rows.findIndex((r) => matchesKey(r, columns, edit.key)) : -1
}

/** Posición en la página → su edición (solo las filas editadas que están en esta página). */
export function editsByRow(edits: RowEdit[], rows: unknown[][], columns: ColumnMeta[]): Map<number, RowEdit> {
  const out = new Map<number, RowEdit>()
  for (const e of edits) {
    const i = editedRowIndex(e, rows, columns)
    if (i >= 0) out.set(i, e)
  }
  return out
}

/** ¿El texto escrito deja la celda como estaba? */
const isUnchanged = (original: unknown, next: string | null) =>
  next === null ? original === null || original === undefined : original !== null && original !== undefined && cellToText(original) === next

/**
 * Aplica un cambio de celda. Volver al valor original quita el cambio; sin cambios, no hay edición.
 * Devuelve la edición nueva (o null).
 */
export function applyChange(
  edit: RowEdit | null,
  row: unknown[],
  columns: ColumnMeta[],
  keyColumns: string[],
  column: string,
  next: string | null,
): RowEdit | null {
  const base = edit ?? { key: keyOf(row, columns, keyColumns), original: {}, changes: {} }
  const original = column in base.original ? base.original[column] : row[indexOf(columns, column)]
  const changes = { ...base.changes }
  const originals = { ...base.original }
  if (isUnchanged(original, next)) {
    delete changes[column]
    delete originals[column]
  } else {
    changes[column] = next
    originals[column] = original
  }
  return Object.keys(changes).length ? { key: base.key, original: originals, changes } : null
}

/**
 * Aplica un cambio de celda a la lista de filas editadas: crea, actualiza o quita la edición de esa fila.
 * `row` es la fila tal como vino de la base (sin cambios).
 */
export function applyChangeTo(
  edits: RowEdit[],
  row: unknown[],
  columns: ColumnMeta[],
  keyColumns: string[],
  column: string,
  next: string | null,
): RowEdit[] {
  const at = edits.findIndex((e) => matchesKey(row, columns, e.key))
  const updated = applyChange(at >= 0 ? edits[at] : null, row, columns, keyColumns, column, next)
  if (at < 0) return updated ? [...edits, updated] : edits
  return updated ? edits.map((e, i) => (i === at ? updated : e)) : edits.filter((_, i) => i !== at)
}

/** Quita la edición de una fila. */
export const withoutRow = (edits: RowEdit[], edit: RowEdit) => edits.filter((e) => e !== edit)

/** Total de celdas cambiadas. */
export const changeCount = (edits: RowEdit[]) => edits.reduce((n, e) => n + Object.keys(e.changes).length, 0)

/** Cambios pendientes: celdas editadas + filas nuevas + filas para borrar. */
export const pendingChanges = (e: TableEdits) => changeCount(e.updates) + e.inserts.length + e.deletes.length

export function toRequest(t: { database: string; schema: string; table: string }, e: TableEdits, dryRun = false): UpdateRowsRequest {
  return {
    database: t.database,
    schema: t.schema,
    table: t.table,
    rows: e.updates,
    ...(e.inserts.length ? { inserts: e.inserts.map((r) => ({ values: r.values })) } : {}),
    ...(e.deletes.length ? { deletes: e.deletes } : {}),
    ...(dryRun && { dryRun }),
  }
}

/** Lo que falló, según la posición que da el backend (`rows`, luego `inserts`, luego `deletes`). */
export type FailedItem = { kind: 'update'; edit: RowEdit } | { kind: 'insert'; row: NewRow } | { kind: 'delete'; del: RowDelete }

export function failedItem(e: TableEdits, at: number | undefined): FailedItem | null {
  if (at === undefined || at < 0) return null
  if (at < e.updates.length) return { kind: 'update', edit: e.updates[at] }
  const i = at - e.updates.length
  if (i < e.inserts.length) return { kind: 'insert', row: e.inserts[i] }
  const d = e.deletes[i - e.inserts.length]
  return d ? { kind: 'delete', del: d } : null
}

/** Una fila nueva como se ve en la rejilla: lo rellenado; si no, DEFAULT, NULL u «obligatorio». */
export function newRowCells(row: NewRow, columns: ColumnMeta[], edits: ReadonlyMap<string, ColumnEdit>): unknown[] {
  return columns.map((c) => {
    if (c.name in row.values) return row.values[c.name]
    const e = edits.get(c.name)
    return e?.hasDefault ? NEW_DEFAULT : e && !e.nullable ? NEW_REQUIRED : null
  })
}

/** Rellena (o cambia) una columna de una fila nueva. */
export function setNewValue(rows: NewRow[], id: string, column: string, value: string | null): NewRow[] {
  return rows.map((r) => (r.id === id ? { ...r, values: { ...r.values, [column]: value } } : r))
}

/**
 * Marca filas de la página para borrar (por su clave) y olvida sus ediciones: al guardar se borran. Las que ya
 * estaban marcadas se quedan como están.
 */
export function markDeleted(e: TableEdits, pageRows: unknown[][], columns: ColumnMeta[], keyColumns: string[]): TableEdits {
  const keys = pageRows.map((r) => keyOf(r, columns, keyColumns))
  const fresh = keys.filter((k) => !e.deletes.some((d) => sameValue(d.key, k)))
  return {
    ...e,
    updates: e.updates.filter((u) => !keys.some((k) => sameValue(u.key, k))),
    deletes: [...e.deletes, ...fresh.map((key) => ({ key }))],
  }
}

/** ¿Está esta fila de la página marcada para borrar? */
export const deletedIndex = (e: TableEdits, row: unknown[], columns: ColumnMeta[]) => e.deletes.findIndex((d) => matchesKey(row, columns, d.key))

/** «id = 5» para nombrar una fila editada. */
export const describeKey = (key: Record<string, unknown>) =>
  Object.entries(key).map(([k, v]) => `${k} = ${cellToText(v)}`).join(', ')

/** La fila con los valores que devolvió la base (por nombre de columna; las que no vienen se quedan igual). */
export function mergeRow(row: unknown[], columns: ColumnMeta[], saved: { columns: ColumnMeta[]; row: unknown[] }): unknown[] {
  const next = [...row]
  saved.columns.forEach((c, i) => {
    const at = indexOf(columns, c.name)
    if (at >= 0) next[at] = saved.row[i]
  })
  return next
}
