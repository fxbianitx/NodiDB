import { createPortal } from 'react-dom'
import { useGridController } from '../hooks/useGridController'
import type { CellFilterRequest, GridColumn, GridEditing, ServerSort } from '../types/results.types'
import { describeCellFilter } from '../utils/cellFilter'
import CellViewer from './CellViewer'
import ColumnSelector from './ColumnSelector'
import GridToolbar from './GridToolbar'
import GridViewport from './GridViewport'
import { txt } from '../i18n'

export interface ResultsGridProps {
  columns: GridColumn[]
  rows: unknown[][]
  /** Nombre de tabla para "Copiar como INSERT". */
  tableName?: string
  /** Si se indica, el orden no se hace en el cliente: se notifica al consumidor (ORDER BY). */
  serverSort?: ServerSort
  /** "Filtrar por este valor": si se omite, el filtro se aplica en el cliente con una píldora. */
  onCellFilter?: (request: CellFilterRequest) => void
  /**
   * Si se indica, no hay barra propia (ni filtro rápido): el selector de columnas se dibuja
   * dentro de este elemento. Lo usa el visor de tablas, que ya tiene su barra de filtros.
   */
  columnsSlot?: HTMLElement | null
  /** Clic en la flecha de una celda FK: abrir la fila referenciada. */
  onOpenReference?: (column: GridColumn, value: unknown) => void
  /** Celdas editables (visor de tablas). Sin esto, la rejilla es de solo lectura. */
  editing?: GridEditing
  /** Filas anteriores (paginación del visor de tablas): la columna # empieza en rowOffset + 1. */
  rowOffset?: number
  /** Espacio libre bajo la última fila (lo que ocupa una barra flotante). */
  bottomSpace?: number
}

/** Rejilla de resultados reutilizable (resultados de consultas y, en la fase 6, visor de tablas). */
export default function ResultsGrid({ columns, rows, tableName = txt.serialize.defaultTable, serverSort, onCellFilter, columnsSlot, onOpenReference, editing, rowOffset, bottomSpace }: ResultsGridProps) {
  const c = useGridController(columns, rows, tableName, serverSort, onCellFilter, editing)
  const { grid } = c
  const columnList = columns.map((col, i) => ({ id: String(i), name: col.name, visible: grid.isVisible(String(i)) }))
  return (
    <div className="flex h-full min-h-0 flex-col bg-bg">
      {columnsSlot !== undefined ? (
        columnsSlot && createPortal(<ColumnSelector columns={columnList} onToggle={grid.toggleColumn} onShowAll={grid.showAllColumns} />, columnsSlot)
      ) : (
        <GridToolbar
          filter={grid.filterText}
          onFilter={grid.setFilterText}
          filterColumnName={grid.filterColumn ? grid.columnName(grid.filterColumn) : null}
          onClearFilterColumn={() => grid.setFilterColumn(null)}
          shown={grid.rows.length}
          total={grid.totalRows}
          columns={columnList}
          onToggleColumn={grid.toggleColumn}
          onShowAll={grid.showAllColumns}
          pills={grid.cellFilters.map((f) => ({ id: f.id, label: describeCellFilter(f, grid.columnName(f.columnId)) }))}
          onRemovePill={grid.removeCellFilter}
        />
      )}
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          <GridViewport c={c} onOpenReference={onOpenReference} rowOffset={rowOffset} bottomSpace={bottomSpace} />
        </div>
        {c.viewed && <CellViewer column={c.viewed.column} value={c.viewed.value} onCopy={() => void c.copyViewed()} onClose={c.closeViewer} />}
      </div>
    </div>
  )
}
