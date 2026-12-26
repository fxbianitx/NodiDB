import { ArrowRight, KeyRound, Link2 } from 'lucide-react'
import { Badge } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { ErColumn, ErRelation } from '../types/er.types'
import { cardinalityLabel, relationColumns, shortName } from '../utils/describe'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Fila de columna: icono de clave, nombre, tipo y si admite nulos. */
export function ColumnRow({ column }: { column: ErColumn }) {
  return (
    <li className="flex h-7 items-center gap-2 rounded-md px-2 font-mono text-[11px] hover:bg-hover">
      <span className="flex w-3.5 shrink-0 justify-center">
        {column.isPrimaryKey ? (
          <KeyRound size={11} className="text-warning" aria-label={common.primaryKey} />
        ) : column.isForeignKey ? (
          <Link2 size={11} className="text-info" aria-label={common.foreignKey} />
        ) : (
          <span className="size-1 rounded-full bg-faint/60" />
        )}
      </span>
      <span className={cn('truncate', column.isPrimaryKey ? 'font-semibold text-text' : 'text-text')}>{column.name}</span>
      <span className="flex-1" />
      <span className="max-w-28 shrink-0 truncate text-faint" title={column.dataType}>{column.dataType}</span>
      <span className={cn('w-7 shrink-0 text-right text-[10px]', column.nullable ? 'text-faint/70' : 'text-muted')} title={column.nullable ? txt.tableDetailParts.allowsNulls : txt.tableDetailParts.doesntAllowNulls}>
        {column.nullable ? 'null' : 'NN'}
      </span>
    </li>
  )
}

interface RelationCardProps {
  relation: ErRelation
  /** 'parent' = la tabla seleccionada apunta a otra; 'child' = otra tabla apunta a la seleccionada. */
  side: 'parent' | 'child'
  onSelect: (tableId: string) => void
}

/** Tarjeta de relación: tabla relacionada, columnas que la unen y cardinalidad. Al pulsarla se centra esa tabla. */
export function RelationCard({ relation: r, side, onSelect }: RelationCardProps) {
  const other = side === 'parent' ? r.toTable : r.fromTable
  const [from, to] = side === 'parent' ? [relationColumns(r, 'from'), `${shortName(r.toTable)}.${relationColumns(r, 'to')}`] : [`${shortName(r.fromTable)}.${relationColumns(r, 'from')}`, relationColumns(r, 'to')]
  return (
    <button
      type="button"
      onClick={() => onSelect(other)}
      title={`${r.constraintName} · centrar ${shortName(other)}`}
      className="group w-full cursor-pointer rounded-md border border-border bg-bg px-2.5 py-2 text-left outline-none transition-colors hover:border-accent/40 hover:bg-hover/40 focus-visible:ring-1 focus-visible:ring-accent"
    >
      <span className="flex items-center gap-2">
        <span className={cn('size-1.5 shrink-0 rounded-full', side === 'parent' ? 'bg-er-parent' : 'bg-er-child')} />
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] font-medium text-text">{shortName(other)}</span>
        <Badge size="sm" className="shrink-0 font-normal">{cardinalityLabel(r)}</Badge>
      </span>
      <span className="mt-1 flex items-center gap-1 pl-3.5 font-mono text-[10.5px] text-muted">
        <span className="truncate">{from}</span>
        <ArrowRight size={10} className="shrink-0 text-faint" />
        <span className="truncate">{to}</span>
      </span>
    </button>
  )
}
