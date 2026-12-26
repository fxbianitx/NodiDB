import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CommandError, type DbMessage } from '@/app/api'
import type { Connection } from '@/app/modules/connections'
import { toDbMessage } from '@/app/modules/db-messages'
import { addHistoryEntry } from '@/app/modules/history'
import type { ColumnMeta } from '@/app/modules/query-editor'
import type { CellInput, GridEditing, RowState } from '@/app/modules/results'
import { getQuerySettings } from '@/app/modules/settings'
import { isProduction } from '@/app/utils/connection'
import { updateRows } from '../services/editingService'
import { editsOf, pendingRows, useRowEditsStore } from '../state/rowEditsStore'
import type { ColumnEdit, NewRow, TableAccess, TableEdits, UpdateRowsResult } from '../types/editing.types'
import { accessReasonText } from '../utils/accessText'
import {
  applyChangeTo, deletedIndex, editedRowIndex, editsByRow, failedItem, markDeleted, matchesKey, newRowCells, pendingChanges, setNewValue,
  toRequest, withoutRow, type FailedItem,
} from '../utils/rowEdits'
import { txt } from '../i18n'

interface Target {
  connectionId: string
  database: string
  schema: string
  table: string
}

interface Options {
  target: Target
  /** Clave del estado de la tabla (`tableViewKey`): los cambios sin guardar se guardan por tabla. */
  tableKey: string
  connection?: Connection
  columns: ColumnMeta[]
  /** Filas de la página tal como vinieron de la base (sin los cambios). */
  rows: unknown[][]
  access: TableAccess | null
  /** Lista de valores para las claves foráneas (por nombre de columna), si la hay. */
  lookupOf?: (column: string) => Pick<CellInput, 'lookup' | 'lookupLabel'> | undefined
  /**
   * Se guardó todo. `edits`: lo que se envió (las filas editadas en el orden de `saved.rows`). Si se añadieron
   * o borraron filas, lo útil es recargar la página; si no, basta con poner las filas guardadas en su sitio.
   */
  onSaved: (edits: TableEdits, saved: UpdateRowsResult) => void
}

export type EditPhase =
  | { kind: 'idle' }
  | { kind: 'saving' }
  /** Producción: las sentencias esperan confirmación. */
  | { kind: 'confirm'; statements: string[] }
  | { kind: 'saved'; durationMs: number; rows: number; deleted: number }
  /** `failed`: la fila que falló (si se sabe). */
  | { kind: 'error'; error: DbMessage; failed?: FailedItem }

/** Cuánto se ve el aviso de «guardado» y el de por qué no se puede editar. */
const SAVED_MS = 2500
const HINT_MS = 4000

const NO_EDITS: ReadonlyMap<string, ColumnEdit> = new Map()

/**
 * Edición del visor de tablas: se pueden cambiar celdas de varias filas, añadir filas y marcar filas para borrar,
 * y guardarlo todo junto (una transacción: todo o nada). Antes de escribir se piden las sentencias exactas
 * (vista previa del backend): se confirman en producción y van al historial, se guarde o falle.
 *
 * Posiciones de fila en la rejilla: primero las de la página (0…n-1) y después las filas nuevas (n, n+1…).
 */
export function useRowEditor({ target, tableKey, connection, columns, rows, access, lookupOf, onSaved }: Options) {
  const edits = useRowEditsStore((s) => editsOf(s, tableKey))
  const write = useCallback((next: Partial<TableEdits>) => useRowEditsStore.getState().set(tableKey, next), [tableKey])
  const current = useCallback(() => editsOf(useRowEditsStore.getState(), tableKey), [tableKey])
  const [phase, setPhase] = useState<EditPhase>({ kind: 'idle' })
  const [hint, setHint] = useState<string | null>(null)
  const [focusRow, setFocusRow] = useState<{ row: number; at: number } | undefined>()
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => [hintTimer, savedTimer].forEach((t) => clearTimeout(t.current)), [])

  // Al cambiar de tabla, el aviso de la anterior no sigue.
  useEffect(() => {
    setPhase({ kind: 'idle' })
    setHint(null)
  }, [tableKey])

  const keyColumns = useMemo(() => access?.keyColumns ?? [], [access])
  const readOnly = useMemo(() => new Set(access?.readOnlyColumns ?? []), [access])
  const columnEdits = useMemo(() => (access ? new Map(access.columns.map((c) => [c.name, c])) : NO_EDITS), [access])
  const inputs = useMemo(
    () =>
      new Map<string, CellInput>(
        (access?.columns ?? []).map((c) => [c.name, { kind: c.input, nullable: c.nullable, options: c.options, ...lookupOf?.(c.name) }]),
      ),
    [access, lookupOf],
  )
  const byRow = useMemo(() => editsByRow(edits.updates, rows, columns), [edits.updates, rows, columns])
  const deletedRows = useMemo(() => {
    const out = new Set<number>()
    if (edits.deletes.length) rows.forEach((r, i) => deletedIndex(edits, r, columns) >= 0 && out.add(i))
    return out
  }, [edits, rows, columns])
  const saving = phase.kind === 'saving'
  const pageSize = rows.length
  /** Fila nueva en esa posición de la rejilla (o undefined si es de la página). */
  const newAt = (row: number): NewRow | undefined => (row >= pageSize ? edits.inserts[row - pageSize] : undefined)

  /** La página con los cambios sin guardar encima, y las filas nuevas al final (lo que ve el usuario). */
  const displayRows = useMemo(() => {
    const page = byRow.size
      ? rows.map((row, i) => {
          const e = byRow.get(i)
          return e ? row.map((v, c) => (columns[c]?.name in e.changes ? e.changes[columns[c].name] : v)) : row
        })
      : rows
    return edits.inserts.length ? [...page, ...edits.inserts.map((r) => newRowCells(r, columns, columnEdits))] : page
  }, [rows, columns, byRow, edits.inserts, columnEdits])

  /** Fila → columnas cambiadas (posiciones de la rejilla). */
  const dirty = useMemo(() => {
    const out = new Map<number, Set<number>>()
    byRow.forEach((e, i) => out.set(i, new Set(columns.flatMap((c, ci) => (c.name in e.changes ? [ci] : [])))))
    edits.inserts.forEach((r, j) => out.set(pageSize + j, new Set(columns.flatMap((c, ci) => (c.name in r.values ? [ci] : [])))))
    return out
  }, [byRow, columns, edits.inserts, pageSize])

  const rowStates = useMemo(() => {
    const out = new Map<number, RowState>()
    deletedRows.forEach((i) => out.set(i, 'deleted'))
    edits.inserts.forEach((_, j) => out.set(pageSize + j, 'new'))
    return out
  }, [deletedRows, edits.inserts, pageSize])

  const errorRow = (() => {
    if (phase.kind !== 'error' || !phase.failed) return -1
    const f = phase.failed
    if (f.kind === 'update') return editedRowIndex(f.edit, rows, columns)
    if (f.kind === 'insert') {
      const j = edits.inserts.findIndex((r) => r.id === f.row.id)
      return j >= 0 ? pageSize + j : -1
    }
    return rows.findIndex((r) => matchesKey(r, columns, f.del.key))
  })()

  const showHint = (text: string) => {
    clearTimeout(hintTimer.current)
    setHint(text)
    hintTimer.current = setTimeout(() => setHint(null), HINT_MS)
  }

  const rowsBlocked = (what: 'insert' | 'delete'): string | null => {
    if (!access) return txt.useRowEditor.checkingWhetherYouCanEdit
    if (saving) return txt.useRowEditor.savingTheChanges
    const allowed = what === 'insert' ? access.canInsert : access.canDelete
    if (allowed) return null
    if (access.reason && access.reason !== 'no_privileges') return accessReasonText(access.reason).description
    return what === 'insert' ? txt.useRowEditor.cantInsertRows : txt.useRowEditor.cantDeleteRows
  }

  /** Por qué no se puede editar esa celda (null si se puede). */
  const blockReason = (row: number, col: number): string | null => {
    if (!access) return txt.useRowEditor.checkingWhetherYouCanEdit
    const name = columns[col]?.name
    if (!name) return txt.useRowEditor.unknownColumn
    if (saving) return txt.useRowEditor.savingTheChanges
    if (newAt(row)) {
      const blocked = rowsBlocked('insert')
      if (blocked) return blocked
      return columnEdits.get(name)?.insertable ? null : txt.useRowEditor.theDatabaseFillsInThe(name)
    }
    if (deletedRows.has(row)) return txt.useRowEditor.thisRowWillBeDeleted
    if (!access.editable) return accessReasonText(access.reason).description
    if (readOnly.has(name)) return txt.useRowEditor.theColumnCantBeModified(name)
    return null
  }

  const resetPhase = () => {
    if (phase.kind === 'error' || phase.kind === 'saved') setPhase({ kind: 'idle' })
  }

  const addRow = () => {
    const blocked = rowsBlocked('insert')
    if (blocked) return showHint(blocked)
    const inserts = [...current().inserts, { id: crypto.randomUUID(), values: {} }]
    write({ inserts })
    setFocusRow({ row: pageSize + inserts.length - 1, at: Date.now() })
    resetPhase()
  }

  const deleteRows = (positions: number[]) => {
    const blocked = rowsBlocked('delete')
    if (blocked) return showHint(blocked)
    let next = current()
    // Las nuevas se quitan sin más; las de la página se marcan para borrar al guardar.
    const newIds = new Set(positions.flatMap((p) => (p >= pageSize && next.inserts[p - pageSize] ? [next.inserts[p - pageSize].id] : [])))
    if (newIds.size) next = { ...next, inserts: next.inserts.filter((r) => !newIds.has(r.id)) }
    const page = positions.filter((p) => p < pageSize).map((p) => rows[p])
    if (page.length) next = markDeleted(next, page, columns, keyColumns)
    write(next)
    setHint(null)
    resetPhase()
  }

  const grid: GridEditing = {
    canEdit: (row, col) => blockReason(row, col) === null,
    onBlocked: (row, col) => {
      const reason = blockReason(row, col)
      if (reason) showHint(reason)
    },
    onEdit: (row, col, value) => {
      const name = columns[col]?.name
      if (!name || blockReason(row, col)) return
      if (value === null && inputs.get(name)?.nullable === false) return showHint(txt.useRowEditor.theColumnDoesntAllowNull(name))
      const added = newAt(row)
      if (added) write({ inserts: setNewValue(current().inserts, added.id, name, value) })
      else if (rows[row]) write({ updates: applyChangeTo(current().updates, rows[row], columns, keyColumns, name, value) })
      else return
      setHint(null)
      resetPhase()
    },
    dirty,
    rowStates,
    errorRow: errorRow >= 0 ? errorRow : undefined,
    inputOf: (col) => inputs.get(columns[col]?.name ?? ''),
    onDiscardRow: (row) => {
      if (saving) return
      const e = current()
      const added = newAt(row)
      if (added) write({ inserts: e.inserts.filter((r) => r.id !== added.id) })
      else if (deletedRows.has(row)) write({ deletes: e.deletes.filter((d) => !matchesKey(rows[row], columns, d.key)) })
      else {
        const edit = byRow.get(row)
        if (!edit) return
        write({ updates: withoutRow(e.updates, edit) })
      }
      if (phase.kind === 'error') setPhase({ kind: 'idle' })
    },
    onSave: () => void save(),
    ...(access?.canInsert && { onAddRow: addRow }),
    ...(access?.canDelete && { onDeleteRows: deleteRows }),
    focusRow,
  }

  const record = (sql: string, status: 'success' | 'error', durationMs: number, rowCount: number, errorMessage?: string) => {
    const settings = getQuerySettings()
    if (!settings.saveHistory || !connection) return
    void addHistoryEntry(
      {
        id: crypto.randomUUID(),
        sql,
        connectionId: connection.id,
        connectionName: connection.name,
        connectionColor: connection.color,
        database: target.database,
        executedAt: new Date().toISOString(),
        durationMs,
        status,
        ...(status === 'success' ? { rowCount } : { errorMessage }),
      },
      settings.maxHistory,
    )
  }

  /** El error y la fila que lo causó (el backend dice su posición en la petición). */
  const failure = (e: unknown, sent: TableEdits): Extract<EditPhase, { kind: 'error' }> => {
    const failed = failedItem(sent, e instanceof CommandError ? e.row : undefined)
    return { kind: 'error', error: toDbMessage(e), ...(failed && { failed }) }
  }

  /** Guarda todos los cambios. En producción (si está activado en Ajustes) pide confirmar antes. */
  const save = async (confirmed = false) => {
    // Del store y no del render: ⌘S en el editor aplica la celda y guarda en el mismo evento.
    const pending = current()
    if (!pendingRows(pending) || saving || !connection) return
    clearTimeout(savedTimer.current)
    setHint(null)
    setPhase({ kind: 'saving' })
    let statements: string[]
    try {
      // Vista previa: valida (permisos, columnas, clave) y da las sentencias exactas.
      statements = (await updateRows(target.connectionId, toRequest(target, pending, true))).statements
    } catch (e) {
      return setPhase(failure(e, pending))
    }
    if (!confirmed && isProduction(connection) && getQuerySettings().confirmProduction) {
      return setPhase({ kind: 'confirm', statements })
    }
    const started = performance.now()
    try {
      const saved = await updateRows(target.connectionId, toRequest(target, pending))
      const total = saved.rows.length + saved.inserted + saved.deleted
      record(saved.statements.join('\n\n'), 'success', saved.durationMs, total)
      onSaved(pending, saved)
      // Solo se quita lo guardado (mientras se guardaba no se podía editar, pero por si acaso).
      const now = current()
      write({
        updates: now.updates.filter((e) => !pending.updates.includes(e)),
        inserts: now.inserts.filter((r) => !pending.inserts.includes(r)),
        deletes: now.deletes.filter((d) => !pending.deletes.includes(d)),
      })
      setPhase({ kind: 'saved', durationMs: saved.durationMs, rows: total, deleted: saved.deleted })
      savedTimer.current = setTimeout(() => setPhase((p) => (p.kind === 'saved' ? { kind: 'idle' } : p)), SAVED_MS)
    } catch (e) {
      const f = failure(e, pending)
      record(statements.join('\n\n'), 'error', performance.now() - started, 0, f.error.message)
      setPhase(f)
    }
  }

  const discard = () => {
    write({ updates: [], inserts: [], deletes: [] })
    setHint(null)
    setPhase({ kind: 'idle' })
  }

  /** Filas editadas o marcadas para borrar que no están en esta página. */
  const deletedOffPage = edits.deletes.length - deletedRows.size
  return {
    edits,
    offPage: edits.updates.length - byRow.size + deletedOffPage,
    changes: pendingChanges(edits),
    displayRows,
    /** Solo si la conexión permite escribir: si no, la rejilla sigue como siempre (doble clic = ver valor). */
    grid: access && !isConnectionReason(access) ? grid : undefined,
    /** Se pueden añadir filas (botón de la barra). */
    canInsert: Boolean(access?.canInsert && !isConnectionReason(access)),
    addRow,
    phase,
    hint,
    save: () => void save(),
    confirm: () => void save(true),
    cancelConfirm: () => setPhase({ kind: 'idle' }),
    discard,
    dismissError: () => setPhase({ kind: 'idle' }),
  }
}

/** Motivos de la conexión (no de la tabla): la barra de estado ya lo dice, la rejilla no insiste. */
function isConnectionReason(a: TableAccess): boolean {
  return ['read_only_setting', 'read_only_server', 'replica', 'read_only_file', 'unsupported'].includes(a.reason ?? '')
}

export type RowEditor = ReturnType<typeof useRowEditor>
