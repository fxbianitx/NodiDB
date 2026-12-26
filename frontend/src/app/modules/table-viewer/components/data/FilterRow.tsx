import { Plus, X } from 'lucide-react'
import { IconButton, Input, Select } from '@/app/components/ui'
import type { ColumnMeta } from '@/app/modules/query-editor'
import { NO_VALUE_OPERATORS, OPERATORS } from '../../constants/viewer.constants'
import type { FilterOperator, TableFilter } from '../../types/table-viewer.types'
import { txt } from '../../i18n'

interface Props {
  filter: TableFilter
  columns: ColumnMeta[]
  error?: string
  /** Solo en la última fila: botón para añadir otra condición. */
  onAdd?: () => void
  onChange: (patch: Partial<TableFilter>) => void
  onRemove?: () => void
  onApply: () => void
}

/** Una condición en una sola línea: columna · operador · valor. Enter aplica. */
export default function FilterRow({ filter: f, columns, error, onAdd, onChange, onRemove, onApply }: Props) {
  const enter = (e: React.KeyboardEvent) => e.key === 'Enter' && onApply()
  const noValue = NO_VALUE_OPERATORS.includes(f.operator)
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Select size="sm" className="w-40 font-mono" aria-label={txt.filterRow.column} placeholder={txt.filterRow.column} value={f.column || undefined} onValueChange={(v) => onChange({ column: v })} options={columns.map((c) => ({ value: c.name, label: c.name }))} />
      <Select size="sm" className="w-[88px]" aria-label={txt.filterRow.operator} value={f.operator} onValueChange={(v) => onChange({ operator: v as FilterOperator })} options={OPERATORS} />
      {!noValue && (
        <Input size="sm" mono className="min-w-24 max-w-md flex-1" aria-label={txt.filterRow.value} title={error} placeholder={f.operator.includes('IN') ? 'a, b, c' : txt.filterRow.search} value={f.value} invalid={!!error} onChange={(e) => onChange({ value: e.target.value })} onKeyDown={enter} />
      )}
      {f.operator === 'BETWEEN' && (
        <Input size="sm" mono className="min-w-24 max-w-48 flex-1" aria-label={txt.filterRow.secondValue} title={error} placeholder={txt.filterRow.to} value={f.value2 ?? ''} invalid={!!error} onChange={(e) => onChange({ value2: e.target.value })} onKeyDown={enter} />
      )}
      {error && <span className="shrink-0 text-[11px] text-error">{error}</span>}
      {onRemove && <IconButton label={txt.filterRow.removeCondition} size="sm" onClick={onRemove}><X size={13} /></IconButton>}
      {onAdd && <IconButton label={txt.filterRow.addConditionAnd} size="sm" onClick={onAdd} disabled={columns.length === 0}><Plus size={13} /></IconButton>}
    </div>
  )
}
