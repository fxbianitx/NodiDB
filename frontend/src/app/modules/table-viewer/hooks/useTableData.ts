import type { DbMessage } from '@/app/api'
import { getConnectionById } from '@/app/modules/connections'
import { toDbMessage } from '@/app/modules/db-messages'
import { useEffect, useMemo, useState } from 'react'
import type { ColumnMeta } from '@/app/modules/query-editor'
import { DEFAULT_PAGE_SIZE } from '../constants/viewer.constants'
import { cancelRead, getTableData } from '../services/tableViewerService'
import type { OrderBy, ResourceStatus, TableDataResponse, TableViewerTarget } from '../types/table-viewer.types'
import { buildSelectSql } from '../utils/buildSelectSql'
import { tableViewKey, useTableViewState } from '../state/tableViewStore'
import { hasNextPage } from '../utils/rowTotal'
import { useTableFilters } from './useTableFilters'
import { useTableTotal } from './useTableTotal'

/** Datos de la tabla: filtros, orden (ORDER BY en servidor), paginación y carga. */
export function useTableData(target: TableViewerTarget, enabled: boolean) {
  const key = tableViewKey(target)
  // Página, tamaño, orden y filtros se guardan por tabla: se recuperan al volver a la pestaña.
  const [pageSize, setPageSizeState] = useTableViewState(key, 'pageSize', DEFAULT_PAGE_SIZE)
  const [page, setPage] = useTableViewState(key, 'page', 0)
  const [orderBy, setOrderByState] = useTableViewState<OrderBy | null>(key, 'orderBy', null)
  const [columns, setColumns] = useState<ColumnMeta[]>([])
  const [state, setState] = useState<{ status: ResourceStatus; data: TableDataResponse | null; error: DbMessage | null }>({ status: 'idle', data: null, error: null })
  const [nonce, setNonce] = useState(0)
  const engine = getConnectionById(target.connectionId)?.engine
  const filters = useTableFilters(columns, key, engine)
  const { applied } = filters
  const offset = page * pageSize

  // Qué se pide: para no dar por buenas, con otros filtros, las filas de antes.
  const wanted = JSON.stringify([key, applied, orderBy, pageSize, offset, nonce])
  const [loaded, setLoaded] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    const runId = crypto.randomUUID()
    let pending = true
    let cancelled = false
    setState((s) => ({ ...s, status: 'loading', error: null }))
    getTableData({ ...target, runId, filters: applied.filters, rawWhere: applied.rawWhere, orderBy, limit: pageSize, offset })
      .then((data) => {
        if (cancelled) return
        setColumns(data.result.columns)
        setLoaded(wanted)
        setState({ status: 'ready', data, error: null })
      })
      .catch((e: unknown) => !cancelled && setState((s) => ({ status: 'error', data: s.data, error: toDbMessage(e) })))
      .finally(() => (pending = false))
    // Otro filtro, otra página o la pestaña cerrada: lo que se estaba leyendo ya no hace falta, tampoco en el servidor.
    return () => {
      cancelled = true
      if (pending) cancelRead(runId)
    }
  }, [enabled, target.connectionId, target.database, target.schema, target.table, applied, orderBy, pageSize, offset, nonce]) // eslint-disable-line react-hooks/exhaustive-deps

  const draftSql = useMemo(
    () => buildSelectSql({ schema: target.schema, table: target.table, filters: applied.filters, rawWhere: applied.rawWhere, orderBy, limit: pageSize, offset }, filters.typeOf, engine),
    [engine, target.schema, target.table, applied, orderBy, pageSize, offset, filters.typeOf],
  )
  // La consulta que de verdad se ejecutó (con el orden por clave primaria que añade el backend); mientras
  // carga, la que se va a pedir.
  const sql = state.status === 'ready' && state.data?.result.statement ? state.data.result.statement : draftSql

  const rows = state.data?.result.rows.length ?? 0
  const totals = useTableTotal({ target, applied, nonce, page: enabled && state.status === 'ready' && loaded === wanted ? { offset, rows, pageSize } : null })

  return {
    ...state,
    columns,
    result: state.data?.result ?? null,
    total: totals.total,
    counting: totals.counting,
    countAll: totals.countAll,
    stopCounting: totals.stopCounting,
    sql,
    /** Consulta sin paginar para exportar; null mientras no haya datos del backend. */
    exportSql: state.status === 'ready' ? (state.data?.exportStatement ?? null) : null,
    page,
    pageSize,
    orderBy,
    from: rows ? offset + 1 : 0,
    to: offset + rows,
    hasPrev: page > 0,
    hasNext: hasNextPage(totals.total, offset + rows, rows, pageSize),
    prev: () => setPage((p) => Math.max(0, p - 1)),
    next: () => setPage((p) => p + 1),
    setPageSize: (n: number) => {
      setPageSizeState(n)
      setPage(0)
    },
    setOrderBy: (o: OrderBy | null) => {
      setOrderByState(o)
      setPage(0)
    },
    filters: {
      ...filters,
      apply: () => {
        const ok = filters.apply()
        if (ok) setPage(0)
        return ok
      },
      clear: () => {
        filters.clear()
        setPage(0)
      },
      replaceWith: (column: string, value: string) => {
        filters.replaceWith(column, value)
        setPage(0)
      },
      replaceAll: (...args: Parameters<typeof filters.replaceAll>) => {
        filters.replaceAll(...args)
        setPage(0)
      },
      addFromCell: (req: Parameters<typeof filters.addFromCell>[0]) => {
        filters.addFromCell(req)
        setPage(0)
      },
    },
    reload: () => setNonce((n) => n + 1),
    /**
     * Cambia filas de la página ya cargada sin volver a pedir la tabla (fila guardada al editar). Recibe las
     * filas y columnas actuales (no las de cuando empezó el guardado): `null` = no tocar nada.
     */
    patchRows: (fn: (rows: unknown[][], columns: ColumnMeta[]) => unknown[][] | null) =>
      setState((s) => {
        if (!s.data) return s
        const rows = fn(s.data.result.rows, s.data.result.columns)
        return rows ? { ...s, data: { ...s.data, result: { ...s.data.result, rows } } } : s
      }),
    /** Cuenta las recargas: los permisos de la tabla se vuelven a pedir con ellas. */
    nonce,
  }
}

export type TableDataApi = ReturnType<typeof useTableData>
