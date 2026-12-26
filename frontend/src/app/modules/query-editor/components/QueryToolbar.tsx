import { AlignLeft, Save } from 'lucide-react'
import { Button, Kbd, Select } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { ROW_LIMIT_CHOICES } from '@/app/modules/settings'
import type { ReactNode } from 'react'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  /** Controles de ejecución (Ejecutar / Cancelar). */
  run: ReactNode
  rowLimit: number | null
  onRowLimitChange: (limit: number | null) => void
  onFormat: () => void
  onSave: () => void
}

export default function QueryToolbar({ run, rowLimit, onRowLimitChange, onFormat, onSave }: Props) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-2">
      {/* La conexión y la base se eligen en la barra lateral; aquí solo se ejecuta. */}
      <div className="shrink-0">{run}</div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Select
          size="sm"
          className="w-[110px]"
          aria-label={txt.queryToolbar.rowLimit}
          value={rowLimit === null ? 'none' : String(rowLimit)}
          onValueChange={(v) => onRowLimitChange(v === 'none' ? null : Number(v))}
          options={ROW_LIMIT_CHOICES}
        />
        <Button size="sm" variant="ghost" onClick={onFormat}>
          <AlignLeft size={13} />
          {txt.queryToolbar.format}
          <span className="hidden xl:inline-flex"><Kbd shortcut={SHORTCUTS.formatSql} /></span>
        </Button>
        <Button size="sm" variant="ghost" onClick={onSave}>
          <Save size={13} />
          {common.save}
          <span className="hidden xl:inline-flex"><Kbd shortcut={SHORTCUTS.saveQuery} /></span>
        </Button>
      </div>
    </div>
  )
}
