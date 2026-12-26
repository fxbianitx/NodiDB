import type { ReactNode } from 'react'
import { Code2, Eraser, FileCode2, Filter } from 'lucide-react'
import { Badge, Button, IconButton, Input } from '@/app/components/ui'
import type { ColumnMeta } from '@/app/modules/query-editor'
import { cn } from '@/app/utils/cn'
import type { TableFiltersApi } from '../../hooks/useTableFilters'
import FilterRow from './FilterRow'
import { txt } from '../../i18n'

interface Props {
  filters: TableFiltersApi
  columns: ColumnMeta[]
  sqlOpen: boolean
  onToggleSql: () => void
  /** Hueco donde la rejilla dibuja su selector de columnas. */
  columnsSlotRef: (el: HTMLElement | null) => void
  onApply: () => void
  onClear: () => void
  /** Acciones de la tabla al final de la barra (p. ej. «Añadir fila»). */
  actions?: ReactNode
}

const toggled = (on: boolean) => cn(on && 'bg-active text-text')

/**
 * Barra de filtros compacta: una fila lista para escribir y aplicar con Enter.
 * Más condiciones con "+"; WHERE libre y SQL generado quedan detrás de un icono.
 */
export default function FilterBar({ filters: f, columns, sqlOpen, onToggleSql, columnsSlotRef, onApply, onClear, actions }: Props) {
  const multi = f.rows.length > 1
  return (
    <div className="flex shrink-0 items-start gap-2 border-b border-border px-2 py-1">
      <Filter size={13} className={cn('mt-1.5 shrink-0', f.activeCount ? 'text-accent' : 'text-faint')} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {f.mode === 'sql' ? (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[length:var(--fs-ui-sm)] text-muted">WHERE</span>
            <Input size="sm" mono className="max-w-3xl" aria-label={txt.filterBar.whereCondition} placeholder="status = 'paid' AND total > 100" value={f.rawText} onChange={(e) => f.setRawText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onApply()} />
          </div>
        ) : (
          f.rows.map((x, i) => (
            <FilterRow
              key={x.id}
              filter={x}
              columns={columns}
              error={f.errors[x.id]}
              onChange={(p) => f.update(x.id, p)}
              onRemove={multi ? () => f.remove(x.id) : undefined}
              onAdd={i === f.rows.length - 1 ? f.add : undefined}
              onApply={onApply}
            />
          ))
        )}
      </div>
      <div className="flex h-6 shrink-0 items-center gap-1">
        {f.activeCount > 0 && <Badge tone="accent" size="sm">{txt.filterBar.active(f.activeCount)}</Badge>}
        <IconButton label={f.mode === 'sql' ? txt.filterBar.backToTheVisualFilter : txt.filterBar.writeTheWhereByHand} size="sm" className={toggled(f.mode === 'sql')} aria-pressed={f.mode === 'sql'} onClick={f.toggleMode}><Code2 size={13} /></IconButton>
        <IconButton label={sqlOpen ? txt.filterBar.hideGeneratedSql : txt.filterBar.showGeneratedSql} size="sm" className={toggled(sqlOpen)} aria-pressed={sqlOpen} onClick={onToggleSql}><FileCode2 size={13} /></IconButton>
        {f.hasInput && <IconButton label={txt.filterBar.clearFilters} size="sm" onClick={onClear}><Eraser size={13} /></IconButton>}
        <Button size="sm" onClick={onApply}>{txt.filterBar.filter}</Button>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
        <div ref={columnsSlotRef} className="contents" />
        {actions && (
          <>
            <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
            {actions}
          </>
        )}
      </div>
    </div>
  )
}
