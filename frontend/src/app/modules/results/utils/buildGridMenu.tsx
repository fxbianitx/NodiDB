import { CircleSlash, Copy, Eye, Filter, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import type { MenuEntry } from '@/app/components/ui'
import type { ExportFormat } from '../types/results.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Handlers {
  onCopy: (format: ExportFormat) => void
  onCopyColumnNames: () => void
  onViewValue: () => void
  onFilterEqual: () => void
  onFilterExclude: () => void
  /** La celda del menú contiene NULL (cambia el texto de los filtros). */
  cellIsNull: boolean
  /** Solo en rejillas editables. */
  onEdit?: () => void
  onSetNull?: () => void
  /** Solo si la fila del menú tiene cambios sin guardar. */
  onDiscardRow?: () => void
  /** Solo si la tabla admite añadir filas. */
  onAddRow?: () => void
  /** Solo si la tabla admite borrar filas: «Borrar fila» o «Borrar N filas». */
  deleteRows?: { label: string; onSelect: () => void }
}

export function buildGridMenu(h: Handlers): MenuEntry[] {
  const icon = <Copy size={13} />
  const filter = <Filter size={13} />
  const cells: MenuEntry[] = h.onEdit && h.onSetNull
    ? [
        { id: 'edit', label: txt.buildGridMenu.editCell, icon: <Pencil size={13} />, shortcut: 'enter', onSelect: h.onEdit },
        { id: 'null', label: txt.buildGridMenu.setToNull, icon: <CircleSlash size={13} />, onSelect: h.onSetNull },
      ]
    : []
  const rows: MenuEntry[] = [
    ...(h.onDiscardRow ? [{ id: 'discard-row', label: txt.buildGridMenu.discardThisRowsChanges, icon: <Undo2 size={13} />, onSelect: h.onDiscardRow }] : []),
    ...(h.onAddRow ? [{ id: 'add-row', label: txt.buildGridMenu.addRow, icon: <Plus size={13} />, onSelect: h.onAddRow }] : []),
    ...(h.deleteRows ? [{ id: 'delete-rows', label: h.deleteRows.label, icon: <Trash2 size={13} />, shortcut: 'mod+backspace', onSelect: h.deleteRows.onSelect }] : []),
  ]
  const edit: MenuEntry[] = [...cells, ...rows]
  if (edit.length) edit.push({ id: 's0', label: '', separator: true })
  return [
    ...edit,
    { id: 'copy', label: common.copy, icon, shortcut: 'mod+c', onSelect: () => h.onCopy('tsv') },
    { id: 'header', label: txt.buildGridMenu.copyWithHeader, icon, shortcut: 'mod+shift+c', onSelect: () => h.onCopy('tsvHeader') },
    { id: 'csv', label: txt.buildGridMenu.copyAsCsv, icon, onSelect: () => h.onCopy('csv') },
    { id: 'json', label: txt.buildGridMenu.copyAsJson, icon, onSelect: () => h.onCopy('json') },
    { id: 'md', label: txt.buildGridMenu.copyAsMarkdown, icon, onSelect: () => h.onCopy('markdown') },
    { id: 'insert', label: txt.buildGridMenu.copyAsInsert, icon, onSelect: () => h.onCopy('insert') },
    { id: 's1', label: '', separator: true },
    { id: 'eq', label: h.cellIsNull ? txt.buildGridMenu.isNull : txt.buildGridMenu.filterByThisValue, icon: filter, onSelect: h.onFilterEqual },
    { id: 'ne', label: h.cellIsNull ? txt.buildGridMenu.isNotNull : txt.buildGridMenu.excludeThisValue, icon: filter, onSelect: h.onFilterExclude },
    { id: 's2', label: '', separator: true },
    { id: 'names', label: txt.buildGridMenu.copyColumnNames, icon, onSelect: h.onCopyColumnNames },
    { id: 'view', label: txt.buildGridMenu.viewValue, icon: <Eye size={13} />, onSelect: h.onViewValue },
  ]
}
