import { ArrowUpRight } from 'lucide-react'
import { memo } from 'react'
import { cn } from '@/app/utils/cn'
import type { CellDraft, CellInput, GridColumn, RowState } from '../types/results.types'
import { formatCell } from '../utils/formatCell'
import { isSecretColumn } from '../utils/secretColumn'
import CellContent from './CellContent'
import CellEditor from './CellEditor'
import { txt } from '../i18n'
import { useLocale } from '@/app/i18n'

interface Props {
  /** Posición visible de la fila. */
  index: number
  /** Número mostrado (índice original + 1). */
  number: number
  /** Ancho de la columna #. */
  numberWidth: number
  values: unknown[]
  /** Índices originales de las columnas visibles y sus anchos. */
  colIndexes: number[]
  widths: number[]
  columns: GridColumn[]
  top: number
  rowHeight: number
  totalWidth: number
  /** Rango seleccionado en esta fila (-1 si no está seleccionada). */
  selC1: number
  selC2: number
  activeCol: number
  rowSelected: boolean
  highlight: string
  /** Abre la fila referenciada por una FK (solo si la columna tiene foreignKey). */
  onOpenReference?: (column: GridColumn, value: unknown) => void
  /** Preferencias de Ajustes › Apariencia. */
  typeColors: boolean
  zebra: boolean
  /** Columnas (índice original) con cambios sin guardar en esta fila. */
  dirtyColumns?: ReadonlySet<number>
  /** El último guardado falló en esta fila. */
  failed?: boolean
  /** Fila nueva o marcada para borrar (sin guardar). */
  state?: RowState
  /** Editor abierto en esta fila (columna visible): solo en la fila en edición. */
  editor?: {
    col: number
    initial: CellDraft
    input?: CellInput
    onDraft: (d: CellDraft) => void
    onCommit: (d: CellDraft, move?: 'next' | 'prev') => void
    onCancel: () => void
    onSave?: () => void
  }
}

function GridRowImpl(p: Props) {
  useLocale()
  const alt = p.zebra && p.index % 2 === 1
  const dirtyRow = Boolean(p.dirtyColumns?.size)
  const added = p.state === 'new'
  const deleted = p.state === 'deleted'
  const bar = p.failed ? 'bg-error' : deleted ? 'bg-error' : added ? 'bg-success' : dirtyRow ? 'bg-warning' : null
  const note = p.failed
    ? txt.gridRow.couldntSaveThisRow
    : deleted
      ? txt.gridRow.willBeDeletedWhenYou
      : added
        ? txt.gridRow.newUnsavedRow
        : dirtyRow
          ? txt.gridRow.rowWithUnsavedChanges
          : undefined
  return (
    <div
      role="row"
      aria-label={deleted ? txt.gridRow.rowMarkedForDeletion : added ? txt.gridRow.newRow : undefined}
      className={cn(
        'group/row absolute left-0 flex border-b border-row-line hover:bg-hover',
        alt && 'bg-row-alt',
        added && 'bg-success/[0.07]',
        deleted && 'bg-error/[0.07] text-faint',
      )}
      style={{ height: p.rowHeight, width: p.totalWidth, transform: `translateY(${p.top}px)` }}
    >
      <div
        data-rownum
        data-r={p.index}
        className={cn(
          'sticky left-0 z-[1] flex shrink-0 cursor-default items-center justify-end border-r border-border pr-2 text-[11px] text-faint',
          p.rowSelected ? 'bg-active' : alt ? 'bg-row-alt group-hover/row:bg-hover' : 'bg-bg group-hover/row:bg-hover',
        )}
        style={{ width: p.numberWidth }}
        title={note}
      >
        {bar && <span aria-hidden className={cn('absolute inset-y-0 left-0 w-0.5', bar)} />}
        {note && <span className="sr-only">{note}: </span>}
        {added ? <span className="font-medium text-success">+</span> : p.number}
      </div>
      {p.colIndexes.map((ci, j) => {
        const inRange = j >= p.selC1 && j <= p.selC2
        const column = p.columns[ci]
        const value = p.values[ci]
        const cell = formatCell(value, column.dataType)
        const canJump = Boolean(p.onOpenReference && column.foreignKey && value !== null && value !== undefined && typeof value !== 'symbol' && !added)
        const dirty = p.dirtyColumns?.has(ci)
        const editing = p.editor?.col === j
        return (
          <div
            key={ci}
            role="gridcell"
            data-cell
            data-r={p.index}
            data-c={j}
            className={cn(
              'relative flex shrink-0 items-center overflow-hidden whitespace-nowrap border-r border-row-line px-2 font-mono text-[length:var(--fs-ui-sm)]',
              inRange && 'bg-accent-soft',
              dirty && !inRange && (p.failed ? 'bg-error/15' : added ? 'bg-success/15' : 'bg-warning/15'),
              p.activeCol === j && 'outline outline-1 -outline-offset-1 outline-accent',
            )}
            style={{ width: p.widths[j] }}
            title={dirty ? txt.gridRow.unsavedChange : undefined}
          >
            {editing && p.editor && <CellEditor initial={p.editor.initial} input={p.editor.input} onDraft={p.editor.onDraft} onCommit={p.editor.onCommit} onCancel={p.editor.onCancel} onSave={p.editor.onSave} />}
            <span className={cn('min-w-0 flex-1', deleted && 'line-through decoration-error/60 opacity-60')}>
              <CellContent cell={cell} highlight={p.highlight} primaryKey={column.isPrimaryKey} secret={isSecretColumn(column.name)} typeColors={p.typeColors} />
            </span>
            {canJump && (
              <button
                type="button"
                title={txt.gridRow.openReference(column.foreignKey!.table, column.foreignKey!.column, String(value))}
                aria-label={txt.gridRow.openTheReferencedRowIn(column.foreignKey!.table)}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  p.onOpenReference!(column, value)
                }}
                className="ml-1 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded text-er-parent opacity-0 hover:bg-hover group-hover/row:opacity-100"
              >
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export default memo(GridRowImpl)
