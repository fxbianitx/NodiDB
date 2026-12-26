import { useEffect, useState } from 'react'
import type { TableDetails } from '@/app/modules/explorer'
import { getTableDdl, getTableDetails } from '../services/tableViewerService'
import type { TableSubTab, TableViewerTarget } from '../types/table-viewer.types'
import { useAsyncResource } from './useAsyncResource'

/** Detalles (estructura y relaciones; también alimentan la cabecera) y DDL (carga solo al visitar su pestaña). */
export function useTableStructure(target: TableViewerTarget, subTab: TableSubTab) {
  const key = `${target.connectionId}|${target.database}|${target.schema}|${target.table}`
  const [ddlVisited, setDdlVisited] = useState(false)
  useEffect(() => {
    if (subTab === 'ddl') setDdlVisited(true)
  }, [subTab])

  const details = useAsyncResource<TableDetails>(() => getTableDetails(target), key)
  const ddl = useAsyncResource<string>(() => getTableDdl(target), key, ddlVisited || subTab === 'ddl')

  return {
    details,
    ddl,
    summary: details.data?.summary ?? null,
    reload: () => {
      details.reload()
      if (ddlVisited) ddl.reload()
    },
  }
}

export type TableStructure = ReturnType<typeof useTableStructure>
