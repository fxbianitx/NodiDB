import {
  getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type ColumnSizingState, type FilterFn, type SortingState, type VisibilityState,
} from '@tanstack/react-table'
import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from '../constants/grid.constants'
import type { CellFilterOperator, ClientCellFilter, GridColumn, ServerSort } from '../types/results.types'
import { matchCellFilter } from '../utils/cellFilter'
import { autofitWidth, initialSizes } from '../utils/columnWidth'
import { cellToText, compareValues, formatCell } from '../utils/formatCell'

interface FilterValue {
  text: string
  column: string | null
}

/** Orden, filtro, columnas visibles y anchos de la rejilla (sobre @tanstack/react-table). */
export function useResultsGrid(columns: GridColumn[], rows: unknown[][], serverSort?: ServerSort) {
  const [clientSorting, setClientSorting] = useState<SortingState>([])
  const server = serverSort?.value
  const sorting: SortingState = serverSort
    ? server ? [{ id: String(columns.findIndex((c) => c.name === server.column)), desc: server.direction === 'desc' }] : []
    : clientSorting
  // Con orden en servidor, el cambio se delega en el consumidor (ORDER BY + nueva petición).
  const applySorting = (next: SortingState) => {
    if (!serverSort) return setClientSorting(next)
    serverSort.onChange(next[0] ? { column: columns[Number(next[0].id)].name, direction: next[0].desc ? 'desc' : 'asc' } : null)
  }
  const [filterText, setFilterText] = useState('')
  const [filterColumn, setFilterColumn] = useState<string | null>(null)
  const [visibility, setVisibility] = useState<VisibilityState>({})
  const [sizing, setSizing] = useState<ColumnSizingState>(() => initialSizes(columns, rows))
  const [cellFilters, setCellFilters] = useState<ClientCellFilter[]>([])
  const deferredText = useDeferredValue(filterText)
  // Un filtro de columna de TanStack por columna, con la lista de sus filtros de celda.
  const columnFilters = useMemo(() => {
    const byColumn = new Map<string, ClientCellFilter[]>()
    for (const f of cellFilters) byColumn.set(f.columnId, [...(byColumn.get(f.columnId) ?? []), f])
    return [...byColumn].map(([id, value]) => ({ id, value }))
  }, [cellFilters])

  const defs = useMemo<ColumnDef<unknown[]>[]>(
    () =>
      columns.map((c, i) => ({
        id: String(i),
        header: c.name,
        accessorFn: (r) => r[i] ?? undefined,
        minSize: MIN_COLUMN_WIDTH,
        maxSize: MAX_COLUMN_WIDTH,
        filterFn: (row, id, value: ClientCellFilter[]) => value.every((f) => matchCellFilter(row.getValue(id), f)),
        sortUndefined: 'last' as const,
        sortDescFirst: false,
        sortingFn: (a, b, id) => compareValues(a.getValue(id), b.getValue(id), c.dataType),
      })),
    [columns],
  )

  const matchCell = useCallback<FilterFn<unknown[]>>(
    (row, columnId, value: FilterValue) => {
      if (!value.text) return true
      if (value.column !== null && value.column !== columnId) return false
      const cell = formatCell(row.getValue(columnId), columns[Number(columnId)].dataType)
      return (cell.kind === 'null' ? 'null' : cellToText(row.getValue(columnId)) || cell.text).toLowerCase().includes(value.text)
    },
    [columns],
  )

  const globalFilter = useMemo<FilterValue>(
    () => ({ text: deferredText.trim().toLowerCase(), column: filterColumn }),
    [deferredText, filterColumn],
  )

  const table = useReactTable({
    data: rows,
    columns: defs,
    state: { sorting, columnVisibility: visibility, columnSizing: sizing, globalFilter, columnFilters },
    onSortingChange: (u) => applySorting(typeof u === 'function' ? u(sorting) : u),
    manualSorting: Boolean(serverSort),
    onColumnVisibilityChange: setVisibility,
    onColumnSizingChange: setSizing,
    columnResizeMode: 'onChange',
    enableMultiSort: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: matchCell,
    getColumnCanGlobalFilter: (c) => c.getIsVisible(),
  })

  const visibleColumns = table.getVisibleLeafColumns()
  const rowModel = table.getRowModel().rows

  return {
    table,
    columns,
    visibleColumns,
    rows: rowModel,
    totalRows: rows.length,
    filterText,
    setFilterText,
    filterColumn,
    setFilterColumn,
    highlight: globalFilter.text,
    cellFilters,
    addCellFilter: (columnId: string, operator: CellFilterOperator, value: unknown) =>
      setCellFilters((l) => [...l, { id: crypto.randomUUID(), columnId, operator, value }]),
    removeCellFilter: (id: string) => setCellFilters((l) => l.filter((f) => f.id !== id)),
    isFiltering: globalFilter.text.length > 0,
    columnName: (id: string) => columns[Number(id)]?.name ?? '',
    columnType: (id: string) => columns[Number(id)]?.dataType ?? '',
    sortColumn: (id: string, dir: 'asc' | 'desc' | false) =>
      applySorting(dir === false ? [] : [{ id, desc: dir === 'desc' }]),
    toggleColumn: (id: string) => setVisibility((v) => ({ ...v, [id]: v[id] === false })),
    hideColumn: (id: string) => setVisibility((v) => ({ ...v, [id]: false })),
    showAllColumns: () => setVisibility({}),
    isVisible: (id: string) => visibility[id] !== false,
    autoFit: (id: string) =>
      setSizing((s) => ({ ...s, [id]: autofitWidth(columns[Number(id)], Number(id), rows) })),
  }
}

export type ResultsGridState = ReturnType<typeof useResultsGrid>
