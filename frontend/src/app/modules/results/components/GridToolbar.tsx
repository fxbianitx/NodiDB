import { X } from 'lucide-react'
import { Badge, SearchInput } from '@/app/components/ui'
import { formatNumber } from '@/app/utils/format'
import ColumnSelector from './ColumnSelector'
import { txt } from '../i18n'

interface Props {
  filter: string
  onFilter: (v: string) => void
  filterColumnName: string | null
  onClearFilterColumn: () => void
  shown: number
  total: number
  columns: { id: string; name: string; visible: boolean }[]
  onToggleColumn: (id: string) => void
  onShowAll: () => void
  /** Filtros de celda activos (resultados de consulta). */
  pills?: { id: string; label: string }[]
  onRemovePill?: (id: string) => void
}

export default function GridToolbar(p: Props) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-2">
      <SearchInput className="w-64" placeholder={txt.gridToolbar.filterResults} aria-label={txt.gridToolbar.filterResults2} value={p.filter} onValueChange={p.onFilter} />
      {p.filterColumnName && (
        <Badge tone="accent" className="gap-1">
          {txt.gridToolbar.in} <span className="font-mono">{p.filterColumnName}</span>
          <button type="button" aria-label={txt.gridToolbar.removeColumnFilter} onClick={p.onClearFilterColumn} className="cursor-pointer"><X size={10} /></button>
        </Badge>
      )}
      {p.pills?.map((pill) => (
        <Badge key={pill.id} tone="accent" className="gap-1 font-mono">
          {pill.label}
          <button type="button" aria-label={txt.gridToolbar.removeFilter(pill.label)} onClick={() => p.onRemovePill?.(pill.id)} className="cursor-pointer"><X size={10} /></button>
        </Badge>
      ))}
      <span className="font-mono text-[11px] text-muted">{txt.gridToolbar.showing(formatNumber(p.shown), formatNumber(p.total))}</span>
      <div className="flex-1" />
      <ColumnSelector columns={p.columns} onToggle={p.onToggleColumn} onShowAll={p.onShowAll} />
    </div>
  )
}
