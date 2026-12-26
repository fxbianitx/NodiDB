import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { toast } from 'sonner'
import { checkDraft } from '../utils/cellValue'
import type { CellDraft, CellFilterRequest, CellPos, ExportFormat, GridColumn, GridEditing, ServerSort, TabularData } from '../types/results.types'
import { useSelectionStatsStore } from '../state/selectionStatsStore'
import { cellFilterOperator } from '../utils/cellFilter'
import { cellToText, isClipped } from '../utils/formatCell'
import { buildGridMenu } from '../utils/buildGridMenu'
import { useCellSelection } from './useCellSelection'
import { useExportResults } from './useExportResults'
import { useResultsGrid } from './useResultsGrid'
import { useSelectionStats } from './useSelectionStats'
import { txt } from '../i18n'

export interface ViewedCell {
  column: GridColumn
  value: unknown
}

const cellOf = (e: MouseEvent) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-cell],[data-rownum]')
  if (!el) return null
  return { row: Number(el.dataset.r), col: el.dataset.c !== undefined ? Number(el.dataset.c) : -1 }
}

/** Reúne rejilla, selección, copiado y visor de celdas; expone los manejadores de eventos delegados. */
export function useGridController(
  columns: GridColumn[],
  rows: unknown[][],
  tableName: string,
  serverSort?: ServerSort,
  /** Si se indica, "Filtrar por este valor" lo resuelve el consumidor; si no, se filtra en el cliente. */
  onCellFilter?: (request: CellFilterRequest) => void,
  /** Si se indica, las celdas se pueden editar (visor de tablas con permisos). */
  editing?: GridEditing,
) {
  const grid = useResultsGrid(columns, rows, serverSort)
  const sel = useCellSelection(grid.rows.length, grid.visibleColumns.length)
  const exporter = useExportResults()
  const [viewed, setViewed] = useState<ViewedCell | null>(null)
  const [menuCell, setMenuCell] = useState<CellPos | null>(null)
  /** Celda en edición (posición visible) y su texto actual. */
  const [editingCell, setEditingCell] = useState<CellPos | null>(null)
  const draft = useRef<CellDraft | null>(null)
  /** Valor con el que se abrió el editor: aplicarlo sin tocarlo no es un cambio. */
  const initialDraft = useRef<CellDraft | null>(null)

  // Estadísticas de la selección para la StatusBar (se limpian al desmontar el grid).
  const stats = useSelectionStats(grid.rows, grid.visibleColumns, columns, sel.range)
  useEffect(() => {
    useSelectionStatsStore.getState().setStats(stats)
    return () => useSelectionStatsStore.getState().setStats(null)
  }, [stats])

  const valueAt = (r: number, c: number): ViewedCell | null => {
    const col = grid.visibleColumns[c]
    const row = grid.rows[r]
    return col && row ? { column: columns[Number(col.id)], value: row.original[Number(col.id)] } : null
  }

  /** Fila y columna originales de una posición visible. */
  const originOf = (r: number, c: number) => {
    const row = grid.rows[r]
    const col = grid.visibleColumns[c]
    return row && col ? { row: row.index, col: Number(col.id) } : null
  }

  /** Intenta editar la celda: si no se puede, el consumidor explica por qué. Devuelve si empezó. */
  const startEdit = (pos: CellPos): boolean => {
    const o = editing && originOf(pos.row, pos.col)
    if (!editing || !o) return false
    if (!editing.canEdit(o.row, o.col)) {
      editing.onBlocked(o.row, o.col)
      return false
    }
    const value = grid.rows[pos.row].original[o.col]
    if (isClipped(value)) {
      toast.info(txt.useGridController.clippedValue)
      return false
    }
    draft.current = { text: cellToText(value), isNull: value === null || value === undefined }
    initialDraft.current = draft.current
    sel.selectCell(pos)
    setEditingCell(pos)
    return true
  }

  /** Guarda el texto de la celda en edición (en la fila, aún sin escribir en la base). */
  const commitEdit = (value: CellDraft | null = draft.current, move?: 'next' | 'prev') => {
    const pos = editingCell
    setEditingCell(null)
    draft.current = null
    const o = pos && originOf(pos.row, pos.col)
    if (!pos || !o || !value || !editing) return
    // Mismas reglas que el editor (vacío → NULL donde toca), también si la celda se fue al hacer scroll.
    const input = editing.inputOf?.(o.col)
    const checked = checkDraft(value, input)
    const final = checked.ok ? checked.draft : value
    // Abrir y salir sin escribir no cambia nada (ni pone NULL donde había vacío o DEFAULT).
    const init = initialDraft.current
    const same = (a: CellDraft, b: CellDraft) => a.isNull === b.isNull && (a.isNull || a.text === b.text)
    const initChecked = init && checkDraft(init, input)
    const untouched = init && (same(value, init) || (initChecked?.ok && same(final, initChecked.draft)))
    initialDraft.current = null
    if (!untouched) editing.onEdit(o.row, o.col, final.isNull ? null : final.text)
    if (move) {
      // Tab: siguiente (o anterior) celda editable de la misma fila.
      const step = move === 'next' ? 1 : -1
      for (let c = pos.col + step; c >= 0 && c < grid.visibleColumns.length; c += step) {
        const next = originOf(pos.row, c)
        if (next && editing.canEdit(next.row, next.col)) return void startEdit({ row: pos.row, col: c })
      }
      sel.selectCell(pos)
    }
  }

  const cancelEdit = () => {
    setEditingCell(null)
    draft.current = null
  }

  /** Filas (índices originales) de la selección, o la de la celda activa. */
  const selectedRows = (): number[] => {
    const r = sel.range ?? (sel.active && { r1: sel.active.row, r2: sel.active.row })
    if (!r) return []
    return grid.rows.slice(r.r1, r.r2 + 1).map((row) => row.index)
  }

  const deleteSelected = () => {
    const rows = selectedRows()
    if (editing?.onDeleteRows && rows.length) editing.onDeleteRows(rows)
  }

  // Fila recién añadida: se enfoca y se edita su primera celda editable (en cuanto aparece en la rejilla).
  const focused = useRef(0)
  useEffect(() => {
    const f = editing?.focusRow
    if (!f || f.at === focused.current) return
    const at = grid.rows.findIndex((r) => r.index === f.row)
    if (at < 0) return
    focused.current = f.at
    let col = 0
    while (col < grid.visibleColumns.length && !editing.canEdit(f.row, Number(grid.visibleColumns[col].id))) col++
    if (col >= grid.visibleColumns.length) return sel.selectCell({ row: at, col: 0 })
    // Primero se lleva a la vista; se edita cuando ya está dibujada (si no, el scroll cerraría el editor).
    sel.selectCell({ row: at, col })
    requestAnimationFrame(() => requestAnimationFrame(() => startEdit({ row: at, col })))
  }) // eslint-disable-line react-hooks/exhaustive-deps

  /** Datos de la selección actual (columnas visibles x filas visibles del rango). */
  const selectionData = (): TabularData | null => {
    const r = sel.range
    if (!r) return null
    const cols = grid.visibleColumns.slice(r.c1, r.c2 + 1)
    return {
      columns: cols.map((c) => columns[Number(c.id)]),
      rows: grid.rows.slice(r.r1, r.r2 + 1).map((row) => cols.map((c) => row.original[Number(c.id)])),
    }
  }

  const copy = (format: ExportFormat) => {
    const data = selectionData()
    if (data) void exporter.copyAs(format, data, tableName)
  }

  const viewActive = () => {
    const v = sel.active && valueAt(sel.active.row, sel.active.col)
    if (v) setViewed(v)
  }

  const onMouseDown = (e: MouseEvent) => {
    const hit = cellOf(e)
    if (!hit || e.button === 2) return
    if (hit.col < 0) {
      // Clic o arrastre sobre el #: selecciona filas completas (todas las columnas visibles).
      e.preventDefault()
      ;(e.currentTarget as HTMLElement).focus() // para que Ctrl/⌘+C copie la selección
      sel.selectRow(hit.row, e.shiftKey)
      sel.beginDrag('row')
      return
    }
    sel.selectCell({ row: hit.row, col: hit.col }, e.shiftKey)
    sel.beginDrag()
  }

  const onMouseOver = (e: MouseEvent) => {
    const hit = cellOf(e)
    const mode = sel.dragMode()
    if (!hit || !mode) return
    if (mode === 'row') sel.selectRow(hit.row, true)
    else if (hit.col >= 0) sel.selectCell({ row: hit.row, col: hit.col }, true)
  }

  const onContextMenu = (e: MouseEvent) => {
    const hit = cellOf(e)
    if (!hit || hit.col < 0) return
    setMenuCell({ row: hit.row, col: hit.col })
    if (!sel.contains(hit.row, hit.col)) sel.selectCell({ row: hit.row, col: hit.col })
  }

  const onDoubleClick = (e: MouseEvent) => {
    const hit = cellOf(e)
    if (!hit || hit.col < 0) return
    // Editable: doble clic edita. Si no, se ve el valor completo.
    if (editing && startEdit(hit)) return
    const v = valueAt(hit.row, hit.col)
    if (v) setViewed(v)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault()
      return copy(e.shiftKey ? 'tsvHeader' : 'tsv')
    }
    // ⌘⌫ / Ctrl+Supr: marcar las filas seleccionadas para borrar.
    if ((e.metaKey || e.ctrlKey) && (e.key === 'Backspace' || e.key === 'Delete') && editing?.onDeleteRows) {
      e.preventDefault()
      return deleteSelected()
    }
    if ((e.key === 'Enter' || e.key === 'F2') && editing && sel.active) {
      e.preventDefault()
      if (startEdit(sel.active)) return
      if (e.key === 'F2') return
    }
    if (e.key === 'Enter') return viewActive()
    if (sel.onKeyDown(e)) e.preventDefault()
  }

  /** Filtra por el valor de la celda del menú contextual (o la activa). */
  const filterByCell = (kind: 'equal' | 'exclude') => {
    const pos = menuCell ?? sel.active
    const leaf = pos && grid.visibleColumns[pos.col]
    const cell = pos && valueAt(pos.row, pos.col)
    if (!leaf || !cell) return
    const operator = cellFilterOperator(cell.value, kind)
    if (onCellFilter) onCellFilter({ column: cell.column.name, operator, value: cellToText(cell.value) })
    else grid.addCellFilter(leaf.id, operator, cell.value)
    sel.clear()
  }

  const menuValue = menuCell ? valueAt(menuCell.row, menuCell.col)?.value : undefined
  const menu = buildGridMenu({
    onCopy: copy,
    onCopyColumnNames: () => {
      const names = selectionData()?.columns.map((c) => c.name).join('\t')
      if (names) void exporter.copyText(names, txt.useGridController.columnNamesCopied)
    },
    onViewValue: viewActive,
    onFilterEqual: () => filterByCell('equal'),
    onFilterExclude: () => filterByCell('exclude'),
    cellIsNull: menuValue === null || menuValue === undefined,
    ...(editing && {
      onEdit: () => {
        const pos = menuCell ?? sel.active
        if (pos) startEdit(pos)
      },
      onDiscardRow:
        editing.onDiscardRow && (() => {
          const pos = menuCell ?? sel.active
          const o = pos && originOf(pos.row, pos.col)
          return o && (editing.dirty.has(o.row) || editing.rowStates?.has(o.row)) ? () => editing.onDiscardRow!(o.row) : undefined
        })(),
      onAddRow: editing.onAddRow,
      deleteRows: editing.onDeleteRows && (() => {
        const n = selectedRows().length
        return n ? { label: n === 1 ? txt.useGridController.deleteRow : txt.useGridController.deleteRows(n), onSelect: deleteSelected } : undefined
      })(),
      onSetNull: () => {
        const pos = menuCell ?? sel.active
        const o = pos && originOf(pos.row, pos.col)
        if (!o) return
        if (isClipped(grid.rows[pos.row].original[o.col])) toast.info(txt.useGridController.clippedValue)
        else if (editing.canEdit(o.row, o.col)) editing.onEdit(o.row, o.col, null)
        else editing.onBlocked(o.row, o.col)
      },
    }),
  })

  return {
    grid, sel, viewed, closeViewer: () => setViewed(null), menu, exporter,
    editing,
    edit: { cell: editingCell, initial: () => draft.current, setDraft: (d: CellDraft) => (draft.current = d), commit: commitEdit, cancel: cancelEdit },
    copyViewed: () => viewed && exporter.copyText(cellToText(viewed.value), txt.useGridController.valueCopied),
    handlers: { onMouseDown, onMouseOver, onContextMenu, onDoubleClick, onKeyDown },
  }
}
