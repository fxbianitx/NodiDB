import { Download } from 'lucide-react'
import { Button, DropdownMenu } from '@/app/components/ui'
import type { FileExportFormat } from '../types/results.types'
import { FILE_FORMAT_ORDER, FILE_FORMATS } from '../utils/fileExport'
import { txt } from '../i18n'

interface Props {
  disabled?: boolean
  onExport: (format: FileExportFormat) => void
}

/** Exportar el resultado completo a archivo (no solo las filas cargadas). */
export default function ExportMenu({ disabled, onExport }: Props) {
  return (
    <DropdownMenu
      align="end"
      items={FILE_FORMAT_ORDER.map((f) => ({ id: f, label: FILE_FORMATS[f].label, onSelect: () => onExport(f) }))}
      trigger={
        <Button size="sm" variant="ghost" disabled={disabled} title={txt.exportMenu.exportsEveryRowNotJust}>
          <Download size={12} />
          {txt.exportMenu.export}
        </Button>
      }
    />
  )
}
