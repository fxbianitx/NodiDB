import { useCallback, useEffect, useMemo } from 'react'
import { editedRowIndex, mergeRow, useRowEditor, useTableAccess } from '@/app/modules/editing'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { useTheme } from '@/app/context/theme/useTheme'
import { useConnections, previewSqlOf } from '@/app/modules/connections'
import { ExportMenu, useExportResults, useFileExport } from '@/app/modules/results'
import { useTableData } from '../hooks/useTableData'
import { useTableStructure } from '../hooks/useTableStructure'
import { tableViewKey, useTableViewState } from '../state/tableViewStore'
import type { InitialFilter, TableSubTab, TableViewerTarget } from '../types/table-viewer.types'
import { foreignKeyLookup } from '../utils/foreignKeyLookup'
import { sqlForView } from '../utils/viewSql'
import DdlView from './DdlView'
import RelationsView from './RelationsView'
import SubTabs from './SubTabs'
import TableActions from './TableActions'
import DataView from './data/DataView'
import StructureView from './structure/StructureView'
import { getEngine } from '@/app/modules/connections'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export interface TableViewerProps {
  target: TableViewerTarget
  initialView?: string
  /** Marca de la petición de apertura: `initialView` solo se aplica una vez por petición (no al volver a la pestaña). */
  requestAt?: number
  /** Filtro inicial (al llegar desde una FK de otra tabla). */
  initialFilter?: InitialFilter
  /** Abre (o activa) otra tabla en el workspace, opcionalmente filtrada. */
  onOpenTable: (target: TableViewerTarget, filter?: InitialFilter) => void
  /** Abre una pestaña de consulta con el SQL indicado. */
  onOpenQuery: (connectionId: string, sql: string) => void
  /** Reasigna la pestaña a la conexión de la ventana (pestañas antiguas o de una conexión borrada). */
  onChangeConnection?: (connectionId: string, database: string) => void
  /** Abre el diagrama ER enfocado en esta tabla y sus vecinas. */
  onOpenDiagram?: (target: TableViewerTarget) => void
}

const NO_COLUMNS: never[] = []
const NO_ROWS: unknown[][] = []

const toSubTab = (v?: string): TableSubTab => (v === 'structure' || v === 'relations' || v === 'ddl' ? v : 'data')

export default function TableViewer({ target, initialView, requestAt, initialFilter, onOpenTable, onOpenQuery, onChangeConnection, onOpenDiagram }: TableViewerProps) {
  const { themeId } = useTheme()
  const { connections } = useConnections()
  const { active } = useActiveConnection()
  const { copyText } = useExportResults()
  const { exportAs } = useFileExport()
  const key = tableViewKey(target)
  const [subTab, setSubTab] = useTableViewState<TableSubTab>(key, 'subTab', toSubTab(initialView))
  // Peticiones ya atendidas: abrir en una vista o con un filtro (desde el explorador o una FK) se aplica una sola vez.
  const [handledAt, setHandledAt] = useTableViewState(key, 'requestAt', 0)
  const [handledFilterAt, setHandledFilterAt] = useTableViewState(key, 'filterAt', 0)
  useEffect(() => {
    if (!requestAt || requestAt === handledAt) return
    setHandledAt(requestAt)
    setSubTab(toSubTab(initialView))
  }, [requestAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // Una ventana = una conexión: si la pestaña apunta a otra, se reasigna a la activa (como las consultas).
  useEffect(() => {
    if (!active || target.connectionId === active.id || !onChangeConnection) return
    const c = connections.find((x) => x.id === active.id)
    onChangeConnection(active.id, c && getEngine(c.engine).singleDatabase ? '' : active.database || target.database)
  }, [active?.id, target.connectionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const structure = useTableStructure(target, subTab)
  const data = useTableData(target, subTab === 'data')
  // Edición por filas: permisos reales de la tabla y cambios sin guardar (se conservan al cambiar de pestaña).
  const access = useTableAccess(target, subTab === 'data', data.nonce)
  const pageColumns = data.result?.columns ?? NO_COLUMNS
  const pageRows = data.result?.rows ?? NO_ROWS
  // Claves foráneas: al editar, lista de valores de la tabla referenciada.
  const details = structure.details.data
  const lookups = useMemo(() => {
    const out = new Map<string, ReturnType<typeof foreignKeyLookup>>()
    for (const c of details?.columns ?? []) {
      if (c.foreignKey) out.set(c.name, foreignKeyLookup({ ...target, schema: c.foreignKey.schema, table: c.foreignKey.table }, c.foreignKey.column))
    }
    return out
  }, [details, target.connectionId, target.database]) // eslint-disable-line react-hooks/exhaustive-deps
  const lookupOf = useCallback(
    (column: string) => {
      const fk = details?.columns.find((c) => c.name === column)?.foreignKey
      const lookup = lookups.get(column)
      return fk && lookup ? { lookup, lookupLabel: `${fk.table}.${fk.column}` } : undefined
    },
    [details, lookups],
  )
  const editor = useRowEditor({
    target,
    tableKey: key,
    connection: connections.find((x) => x.id === target.connectionId),
    columns: pageColumns,
    rows: pageRows,
    access,
    lookupOf,
    onSaved: (edits, saved) => {
      // Filas nuevas o borradas: cambian la página (orden, total, paginación), se vuelve a leer.
      if (saved.inserted || saved.deleted) return data.reload()
      // Solo ediciones: se busca la fila por su clave en la página de ese momento (el usuario pudo cambiar de
      // página mientras se guardaba).
      data.patchRows((rows, columns) => {
        let next: unknown[][] | null = null
        edits.updates.forEach((edit, n) => {
          const i = editedRowIndex(edit, rows, columns)
          if (i < 0 || !saved.rows[n]) return
          next ??= [...rows]
          next[i] = mergeRow(rows[i], columns, saved.rows[n])
        })
        return next
      })
    },
  })
  const openRelated = (schema: string, table: string) => onOpenTable({ ...target, schema, table })
  const openReference = (ref: { schema: string; table: string; column: string }, value: unknown) =>
    onOpenTable({ ...target, schema: ref.schema, table: ref.table }, { column: ref.column, value: String(value), at: Date.now() })

  useEffect(() => {
    if (!initialFilter || initialFilter.at === handledFilterAt) return
    setHandledFilterAt(initialFilter.at)
    setSubTab('data')
    if (initialFilter.filters || initialFilter.rawWhere) data.filters.replaceAll(initialFilter.filters ?? [], initialFilter.rawWhere)
    else if (initialFilter.column !== undefined) data.filters.replaceWith(initialFilter.column, initialFilter.value ?? '')
  }, [initialFilter?.at]) // eslint-disable-line react-hooks/exhaustive-deps

  const engine = connections.find((x) => x.id === target.connectionId)?.engine
  const introspection = engine ? getEngine(engine).introspection : undefined
  const sql = sqlForView({ subTab, schema: target.schema, table: target.table, dataSql: data.sql, ddl: structure.ddl.data, previewSql: previewSqlOf(target.connectionId, target.schema, target.table), introspection })

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg">
      <SubTabs
        value={subTab}
        onChange={setSubTab}
        actions={
          <TableActions
            onRefresh={() => {
              data.reload()
              structure.reload()
            }}
            onOpenQuery={() => onOpenQuery(target.connectionId, sql)}
            onOpenDiagram={onOpenDiagram && (() => onOpenDiagram(target))}
            exportMenu={
              subTab === 'data' && (
                <ExportMenu
                  disabled={!data.result}
                  onExport={(format) =>
                    void exportAs(format, {
                      connectionId: data.exportSql ? target.connectionId : undefined,
                      database: target.database,
                      sql: data.exportSql ?? '',
                      table: [target.schema, target.table].filter(Boolean),
                      baseName: target.table,
                      loaded: { columns: data.result?.columns ?? [], rows: data.result?.rows ?? [] },
                    })
                  }
                />
              )
            }
          />
        }
      />
      <div className="min-h-0 flex-1">
        {subTab === 'data' && <DataView d={data} editor={editor} connection={connections.find((x) => x.id === target.connectionId)} table={target.table} summary={structure.summary} details={structure.details.data} onOpenReference={openReference} onCopySql={() => void copyText(data.sql, common.sqlCopied)} />}
        {subTab === 'structure' && <StructureView details={structure.details} onOpenTable={openRelated} />}
        {subTab === 'relations' && <RelationsView details={structure.details} onOpenTable={openRelated} onOpenDiagram={onOpenDiagram && (() => onOpenDiagram(target))} />}
        {subTab === 'ddl' && (
          <DdlView ddl={structure.ddl} theme={themeId} onCopy={() => void copyText(structure.ddl.data ?? '', txt.ddlView.ddlCopied)} onOpenQuery={() => onOpenQuery(target.connectionId, sql)} />
        )}
      </div>
    </div>
  )
}
