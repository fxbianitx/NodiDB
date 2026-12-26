import { invoke } from '@/app/api'
import type { TableDetails } from '@/app/modules/explorer'
// Importar el mock lo inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/tableData.mock'
import type { CountRowsRequest, RowTotal, TableDataRequest, TableDataResponse, TableViewerTarget } from '../types/table-viewer.types'

export const getTableData = (req: TableDataRequest) => invoke<TableDataResponse>('get_table_data', req)

/** Cuántas filas cumplen los filtros. Aparte de la página: contar puede costar mucho más que leerla. */
export const countTableRows = (req: CountRowsRequest) => invoke<RowTotal>('count_table_rows', req)

/** Para en el servidor una página o un recuento que ya no hace falta. */
export const cancelRead = (runId: string) => void invoke<null>('cancel_query', { runId }).catch(() => undefined)

/** Detalles y DDL usan los comandos del explorador (mismo contrato con el backend). */
export const getTableDetails = (t: TableViewerTarget) =>
  invoke<TableDetails>('get_table_details', { ...t })

export const getTableDdl = (t: TableViewerTarget) => invoke<string>('get_table_ddl', { ...t })
