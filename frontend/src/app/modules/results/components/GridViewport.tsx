import { useVirtualizer } from '@tanstack/react-virtual'
import { SearchX, Table2 } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { EmptyState } from '@/app/components/shared'
import { useGridSettings, useRowHeight } from '@/app/modules/settings'
import { Button, ContextMenu, type MenuEntry } from '@/app/components/ui'
import { ROW_HEIGHT, rowNumberWidth } from '../constants/grid.constants'
import type { useGridController } from '../hooks/useGridController'
import { useDragAutoScroll } from '../hooks/useDragAutoScroll'
import { useGridScroll } from '../hooks/useGridScroll'
import type { GridColumn } from '../types/results.types'
import GridRow from './GridRow'
import HeaderCell from './HeaderCell'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

type Controller = ReturnType<typeof useGridController>

export default function GridViewport({ c, onOpenReference, rowOffset = 0, bottomSpace = 0 }: {
  c: Controller
  onOpenReference?: (column: GridColumn, value: unknown) => void
  /** Filas anteriores a esta página: el número de fila sigue la paginación. */
  rowOffset?: number
  bottomSpace?: number
}) {
  const { grid, sel, handlers, menu } = c
  const scroller = useRef<HTMLDivElement>(null)
  const rowHeight = useRowHeight(ROW_HEIGHT)
  const gridSettings = useGridSettings()
  const rows = grid.rows
  const leaves = grid.visibleColumns
  const sizing = grid.table.getState().columnSizing

  const colIndexes = useMemo(() => leaves.map((l) => Number(l.id)), [leaves])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const widths = useMemo(() => leaves.map((l) => l.getSize()), [leaves, sizing])
  const numberWidth = rowNumberWidth(rowOffset + rows.length)
  const totalWidth = numberWidth + widths.reduce((a, b) => a + b, 0)

  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => rowHeight, overscan: 12, scrollPaddingEnd: bottomSpace })
  useGridScroll(scroller, virtualizer, sel.active, widths, numberWidth, bottomSpace)
  useDragAutoScroll({
    scroller,
    rowHeight,
    rowCount: rows.length,
    dragMode: sel.dragMode,
    onRow: (row, mode) => (mode === 'row' ? sel.selectRow(row, true) : sel.selectCell({ row, col: sel.active?.col ?? 0 }, true)),
  })

  const headerMenu = (id: string): MenuEntry[] => [
    { id: 'asc', label: txt.gridViewport.sortAscending, onSelect: () => grid.sortColumn(id, 'asc') },
    { id: 'desc', label: txt.gridViewport.sortDescending, onSelect: () => grid.sortColumn(id, 'desc') },
    { id: 's', label: '', separator: true },
    { id: 'hide', label: txt.gridViewport.hideColumn, onSelect: () => grid.hideColumn(id) },
    { id: 'copy', label: common.copyName, onSelect: () => void c.exporter.copyText(grid.columnName(id), common.nameCopied) },
    { id: 'filter', label: txt.gridViewport.filterByThisColumn, onSelect: () => grid.setFilterColumn(id) },
  ]

  const r = sel.range
  const fullRows = Boolean(r && r.c1 === 0 && r.c2 === leaves.length - 1)

  return (
    <ContextMenu items={menu}>
      <div
        ref={scroller}
        role="grid"
        aria-rowcount={rows.length}
        tabIndex={0}
        onKeyDown={handlers.onKeyDown}
        onMouseDown={handlers.onMouseDown}
        onMouseOver={handlers.onMouseOver}
        onDoubleClick={handlers.onDoubleClick}
        onContextMenu={handlers.onContextMenu}
        // Si la celda en edición sale de la vista al hacer scroll, se guarda lo escrito antes de que desaparezca.
        onScroll={() => c.edit.cell && !virtualizer.getVirtualItems().some((v) => v.index === c.edit.cell!.row) && c.edit.commit()}
        className="relative h-full select-none overflow-auto outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div style={{ width: totalWidth, minWidth: '100%' }}>
          <div role="row" className="sticky top-0 z-10 flex h-[38px] border-b border-border bg-sidebar" style={{ width: totalWidth }}>
            <div
              onClick={sel.selectAll}
              className="sticky left-0 z-20 flex shrink-0 cursor-pointer items-center justify-end border-r border-border bg-sidebar pr-2 text-[11px] text-faint"
              style={{ width: numberWidth }}
            >
              #
            </div>
            {grid.table.getHeaderGroups()[0].headers.filter((h) => h.column.getIsVisible()).map((h, j) => (
              <div key={h.id} className="flex" onKeyDown={(e) => e.stopPropagation()} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}>
                <HeaderCell
                  header={h}
                  column={c.grid.columns[Number(h.id)]}
                  menu={headerMenu(h.id)}
                  onSort={() => h.column.toggleSorting(undefined, false)}
                  onSelectColumn={() => sel.selectColumn(j)}
                  onAutoFit={() => grid.autoFit(h.id)}
                />
              </div>
            ))}
          </div>
          <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((v) => {
              const row = rows[v.index]
              const inRows = r && v.index >= r.r1 && v.index <= r.r2
              const editingHere = c.edit.cell?.row === v.index
              const dirty = c.editing?.dirty.get(row.index)
              return (
                <GridRow
                  key={row.id}
                  index={v.index}
                  number={rowOffset + row.index + 1}
                  numberWidth={numberWidth}
                  values={row.original}
                  colIndexes={colIndexes}
                  widths={widths}
                  columns={grid.columns}
                  top={v.start}
                  rowHeight={rowHeight}
                  totalWidth={totalWidth}
                  selC1={inRows && r ? r.c1 : -1}
                  selC2={inRows && r ? r.c2 : -2}
                  activeCol={sel.active?.row === v.index ? sel.active.col : -1}
                  rowSelected={Boolean(inRows && fullRows)}
                  highlight={grid.highlight}
                  onOpenReference={onOpenReference}
                  typeColors={gridSettings.typeColors}
                  zebra={gridSettings.zebra}
                  dirtyColumns={dirty}
                  failed={c.editing?.errorRow === row.index}
                  state={c.editing?.rowStates?.get(row.index)}
                  editor={
                    editingHere
                      ? {
                          col: c.edit.cell!.col,
                          initial: c.edit.initial() ?? { text: '', isNull: false },
                          input: c.editing?.inputOf?.(colIndexes[c.edit.cell!.col]),
                          onDraft: c.edit.setDraft,
                          onCommit: (d, move) => {
                            c.edit.commit(d, move)
                            if (!move) scroller.current?.focus()
                          },
                          onCancel: () => {
                            c.edit.cancel()
                            scroller.current?.focus()
                          },
                          onSave: c.editing?.onSave && (() => {
                            scroller.current?.focus()
                            c.editing?.onSave?.()
                          }),
                        }
                      : undefined
                  }
                />
              )
            })}
          </div>
          {bottomSpace > 0 && <div aria-hidden style={{ height: bottomSpace }} />}
          {/* Sin filas de origen (p. ej. una consulta que no devuelve nada) no hay filtro que limpiar. */}
          {rows.length === 0 && grid.totalRows === 0 && <EmptyState icon={Table2} title={txt.gridViewport.noRows} description={txt.gridViewport.theQueryReturnedNoRows} className="py-10" />}
          {rows.length === 0 && grid.totalRows > 0 && <EmptyState icon={SearchX} title={common.noMatches} description={txt.gridViewport.noRowsMatchTheFilter} className="py-10" action={<Button size="sm" onClick={() => { grid.setFilterText(''); grid.setFilterColumn(null) }}>{common.clearFilter}</Button>} />}
        </div>
      </div>
    </ContextMenu>
  )
}

