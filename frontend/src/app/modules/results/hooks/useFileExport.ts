import { toast } from 'sonner'
import { CommandError, isDesktopApp } from '@/app/api'
import { formatBytes, formatNumber } from '@/app/utils/format'
import type { ExportSource, FileExportFormat } from '../types/results.types'
import { cancelExport, exportData, onExportProgress, pickExportPath } from '../services/exportService'
import { downloadText, timestampedName } from '../utils/download'
import { FILE_FORMATS } from '../utils/fileExport'
import { FORMAT_META, serialize } from '../utils/serialize'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path

/**
 * «Exportar» a archivo. En la app de escritorio el backend vuelve a ejecutar la sentencia (en solo lectura) y
 * escribe TODAS las filas por lotes, con progreso y cancelación. En el navegador, solo las filas cargadas.
 */
export function useFileExport() {
  const inMemory = (format: FileExportFormat, source: ExportSource) => {
    const memory = FILE_FORMATS[format].inMemory
    if (!memory) {
      toast.error(txt.useFileExport.isOnlyAvailableInThe(FILE_FORMATS[format].label))
      return
    }
    const name = timestampedName(source.baseName, FILE_FORMATS[format].ext)
    downloadText(name, serialize(memory, source.loaded, source.table.join('.') || txt.serialize.defaultTable), FORMAT_META[memory].mime)
    toast.success(txt.useFileExport.exportedLoadedRows(name, formatNumber(source.loaded.rows.length)))
  }

  const exportAs = async (format: FileExportFormat, source: ExportSource) => {
    if (!isDesktopApp() || !source.connectionId) return inMemory(format, source)
    const info = FILE_FORMATS[format]
    const path = await pickExportPath(timestampedName(source.baseName, info.ext), info.kind, info.ext)
    if (!path) return
    const exportId = crypto.randomUUID()
    const cancel = { label: common.cancel, onClick: () => void cancelExport(exportId) }
    toast.loading(txt.useFileExport.exporting(fileName(path)), { id: exportId, action: cancel, duration: Infinity })
    const stop = await onExportProgress(exportId, (rows) =>
      toast.loading(txt.useFileExport.exportingRows(fileName(path), formatNumber(rows)), { id: exportId, action: cancel, duration: Infinity }),
    )
    try {
      const done = await exportData({
        connectionId: source.connectionId,
        exportId,
        database: source.database,
        sql: source.sql,
        format,
        path,
        options: { header: true, table: source.table },
      })
      toast.success(txt.useFileExport.exportedRowsTo(formatNumber(done.rows), fileName(done.path), formatBytes(done.bytes)), { id: exportId, action: undefined, duration: 5000 })
    } catch (e) {
      if (e instanceof CommandError && e.code === 'CANCELLED') toast.info(txt.useFileExport.exportCanceled, { id: exportId, action: undefined, duration: 3000 })
      else toast.error(txt.useFileExport.couldntExport(e instanceof Error ? e.message : String(e)), { id: exportId, action: undefined, duration: 8000 })
    } finally {
      stop()
    }
  }

  return { exportAs }
}
