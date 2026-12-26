import { useMemo, useRef, useState } from 'react'
import type { DatabaseEngine } from '@/app/context/connection/connection.types'
import type { ColumnMeta } from '@/app/modules/query-editor'
import type { CellFilterRequest } from '@/app/modules/results'
import type { FilterErrors, FilterOperator, TableFilter } from '../types/table-viewer.types'
import { NO_VALUE_OPERATORS } from '../constants/viewer.constants'
import { conditionSql } from '../utils/buildSelectSql'
import { validateFilters } from '../utils/filterValidation'
import { useTableViewState } from '../state/tableViewStore'
import { useLocale } from '@/app/i18n'

export interface AppliedFilters {
  filters: TableFilter[]
  rawWhere: string | null
}

const NONE: AppliedFilters = { filters: [], rawWhere: null }
const NO_FILTERS: TableFilter[] = []
/** Fila sin valor: se ignora al aplicar (así la barra puede tener siempre una fila lista para escribir). */
const isBlank = (f: TableFilter) =>
  !NO_VALUE_OPERATORS.includes(f.operator) && !f.value.trim() && !(f.value2 ?? '').trim()

/** Filtros del visor: edición, validación, modo SQL y filtros aplicados. */
export function useTableFilters(columns: ColumnMeta[], viewKey: string, engine?: DatabaseEngine) {
  // Se guardan por tabla (ver tableViewStore); los errores visibles no.
  const [filters, setFilters] = useTableViewState<TableFilter[]>(viewKey, 'filters', NO_FILTERS)
  const [mode, setMode] = useTableViewState<'visual' | 'sql'>(viewKey, 'filterMode', 'visual')
  const [rawText, setRawText] = useTableViewState(viewKey, 'rawWhere', '')
  const [applied, setApplied] = useTableViewState<AppliedFilters>(viewKey, 'applied', NONE)
  const [showErrors, setShowErrors] = useState(false)

  const typeOf = (name: string) => columns.find((c) => c.name === name)?.dataType
  const effective = useMemo(() => filters.filter((f) => !isBlank(f)), [filters])
  const locale = useLocale() // los errores son texto
  const errors: FilterErrors = useMemo(
    () => (mode === 'visual' ? validateFilters(effective, (n) => columns.find((c) => c.name === n)?.dataType) : {}),
    [effective, columns, mode, locale], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // Id estable: al empezar a escribir la fila pasa a ser un filtro real sin perder el foco.
  const draftId = useRef(crypto.randomUUID())
  const draft: TableFilter = { id: draftId.current, column: columns[0]?.name ?? '', operator: '=', value: '' }
  /** Filas a mostrar: siempre al menos una, aunque no haya filtros. */
  const rows = filters.length ? filters : [draft]

  const add = () =>
    setFilters((f) => [
      ...(f.length ? f : [draft]),
      { id: crypto.randomUUID(), column: columns[0]?.name ?? '', operator: '=' as FilterOperator, value: '' },
    ])
  const update = (id: string, patch: Partial<TableFilter>) =>
    !filters.length && id === draftId.current
      ? (setFilters([{ ...draft, ...patch }]), (draftId.current = crypto.randomUUID()))
      : setFilters((f) => f.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const remove = (id: string) => setFilters((f) => f.filter((x) => x.id !== id))

  const toggleMode = () => {
    // Las filas sin valor no cuentan: serían `id = ''`.
    if (mode === 'visual' && !rawText.trim() && effective.length)
      setRawText(effective.map((f) => conditionSql(f, typeOf, engine)).join(' AND '))
    setMode((m) => (m === 'visual' ? 'sql' : 'visual'))
    setShowErrors(false)
  }

  /** Devuelve true si se aplicó (y los datos deben recargarse desde la primera página). */
  const apply = (): boolean => {
    if (mode === 'visual') {
      setShowErrors(true)
      if (Object.keys(errors).length) return false
      setApplied({ filters: effective, rawWhere: null })
    } else {
      setApplied({ filters: [], rawWhere: rawText.trim() || null })
    }
    return true
  }

  /** "Filtrar por este valor" desde una celda: añade el filtro y lo aplica al momento. */
  const addFromCell = (req: CellFilterRequest) => {
    const f: TableFilter = { id: crypto.randomUUID(), column: req.column, operator: req.operator, value: req.value }
    if (mode === 'sql') {
      const cond = conditionSql(f, typeOf, engine)
      const next = rawText.trim() ? `${rawText.trim()} AND ${cond}` : cond
      setRawText(next)
      setApplied({ filters: [], rawWhere: next })
      return
    }
    const next = [...filters, f]
    setFilters(next)
    setApplied({ filters: next.filter((x) => !isBlank(x)), rawWhere: null })
    setShowErrors(false)
  }

  /** Sustituye todos los filtros por `columna = valor` y lo aplica (al llegar desde una FK). */
  const replaceWith = (column: string, value: string) => {
    const f: TableFilter = { id: crypto.randomUUID(), column, operator: '=', value }
    setMode('visual')
    setFilters([f])
    setApplied({ filters: [f], rawWhere: null })
    setShowErrors(false)
  }

  /**
   * Sustituye todos los filtros por los dados y los aplica (abrir desde un agente o un enlace). Con condición SQL
   * libre, todo pasa al modo SQL (los filtros simples se escriben como SQL delante, unidos con AND).
   */
  const replaceAll = (list: Omit<TableFilter, 'id'>[], rawWhere?: string) => {
    const next = list.map((f) => ({ ...f, id: crypto.randomUUID() }))
    if (rawWhere?.trim()) {
      const text = [...next.map((f) => conditionSql(f, typeOf, engine)), `(${rawWhere.trim()})`].join(' AND ')
      setMode('sql')
      setFilters(next)
      setRawText(text)
      setApplied({ filters: [], rawWhere: text })
      setShowErrors(false)
      return
    }
    setMode('visual')
    setFilters(next)
    setApplied({ filters: next, rawWhere: null })
    setShowErrors(false)
  }

  const clear = () => {
    setFilters([])
    setRawText('')
    setApplied(NONE)
    setShowErrors(false)
  }

  return {
    filters, rows, mode, rawText,
    hasInput: filters.length > 0 || rawText.trim() !== '' || applied.filters.length > 0 || applied.rawWhere !== null, setRawText, applied, typeOf,
    errors: showErrors ? errors : {},
    activeCount: applied.rawWhere ? 1 : applied.filters.length,
    add, update, remove, toggleMode, apply, clear, addFromCell, replaceWith, replaceAll,
  }
}

export type TableFiltersApi = ReturnType<typeof useTableFilters>
