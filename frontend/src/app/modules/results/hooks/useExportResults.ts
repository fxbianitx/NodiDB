import { toast } from 'sonner'
import type { ExportFormat, TabularData } from '../types/results.types'
import { FORMAT_META, serialize } from '../utils/serialize'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Copiar al portapapeles en todos los formatos (exportar a archivo: `useFileExport`). */
export function useExportResults() {
  const copyText = async (text: string, message = txt.useExportResults.copied) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(message)
    } catch {
      toast.error(common.copyFailed)
    }
  }

  const copyAs = (format: ExportFormat, data: TabularData, table?: string) =>
    copyText(serialize(format, data, table, useActiveConnectionStore.getState().active?.engine), txt.useExportResults.copiedAs(FORMAT_META[format].label))

  return { copyText, copyAs }
}
