import { invoke } from '@/app/api'
import type { FileExportFormat } from '../types/results.types'
import { txt } from '../i18n'

export interface ExportRequest {
  connectionId: string
  exportId: string
  database: string
  sql: string
  format: FileExportFormat
  path: string
  options: { header: boolean; table: string[] }
}

export interface ExportSummary {
  rows: number
  bytes: number
  path: string
  durationMs: number
}

export const exportData = (request: ExportRequest) => invoke<ExportSummary>('export_data', { request })

/** Mismo mecanismo que cancelar una consulta: el `exportId` hace de `runId`. */
export const cancelExport = (exportId: string) => invoke<null>('cancel_query', { runId: exportId })

/** Avisos de progreso (`export-progress`) de una exportación. Devuelve la función para dejar de escuchar. */
export async function onExportProgress(exportId: string, cb: (rows: number) => void): Promise<() => void> {
  const { listen } = await import('@tauri-apps/api/event')
  return listen<{ exportId: string; rows: number }>('export-progress', (e) => {
    if (e.payload.exportId === exportId) cb(e.payload.rows)
  })
}

export async function pickExportPath(defaultName: string, kind: string, ext: string): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog')
  return save({ title: txt.exportService.exportResults, defaultPath: defaultName, filters: [{ name: kind, extensions: [ext] }] })
}
