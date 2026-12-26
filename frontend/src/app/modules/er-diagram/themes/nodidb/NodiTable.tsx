import { Eye, KeyRound, Link2, Table2 } from 'lucide-react'
import { cn } from '@/app/utils/cn'
import { formatCompact } from '@/app/utils/format'
import { ER_TONE_COLORS, HEADER_HEIGHT, MORE_ROW_HEIGHT, ROW_HEIGHT } from '../../constants/er.constants'
import { Ends } from '../../components/TableHandles'
import type { ErColumn } from '../../types/er.types'
import { TABLE_HANDLE } from '../../utils/handles'
import { ToneLabel } from '../toneLabel'
import type { ThemedTableProps } from '../types'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

function ColumnRow({ column, linked }: { column: ErColumn; linked: boolean }) {
  return (
    <div className="relative flex items-center gap-1.5 px-2.5" style={{ height: ROW_HEIGHT }}>
      <span className="flex w-3.5 shrink-0 justify-center">
        {column.isPrimaryKey ? <KeyRound size={11} className="text-warning" /> : column.isForeignKey ? <Link2 size={11} className="text-info" /> : null}
      </span>
      <span className={cn('truncate font-mono text-[12px]', column.isPrimaryKey ? 'font-medium text-text' : 'text-text/90')}>{column.name}</span>
      <span className="min-w-2 flex-1" />
      <span className="max-w-[45%] shrink-0 truncate font-mono text-[11px] text-muted">{column.dataType}</span>
      {linked && <Ends column={column.name} across />}
    </div>
  )
}

/** Tabla del estilo propio de NodiDB: tarjeta redondeada con los colores del tema. */
export default function NodiTable({ table, columns, hiddenCount, canCollapse, linkedColumns, across, selected, tone, onToggle }: ThemedTableProps) {
  const isView = table.kind !== 'table'
  return (
    <div
      className={cn(
        'relative h-full overflow-hidden rounded-md border bg-[var(--er-node-bg)] shadow-[var(--er-node-shadow)] transition-[opacity,border-color,box-shadow]',
        isView ? 'border-dashed' : 'border-solid',
        selected && 'shadow-[0_0_0_1px_var(--er-focus)]',
      )}
      style={{ borderColor: selected ? ER_TONE_COLORS.focus : tone === 'normal' ? 'var(--er-node-border)' : ER_TONE_COLORS[tone] }}
    >
      <div className="relative flex items-center gap-1.5 border-b border-[var(--er-node-border)] bg-[var(--er-node-header)] px-2.5" style={{ height: HEADER_HEIGHT }}>
        {isView ? <Eye size={13} className="shrink-0 text-muted" /> : <Table2 size={13} className="shrink-0 text-muted" />}
        <span className="truncate font-mono text-[12px] font-semibold text-text">{table.name}</span>
        <span className="min-w-2 flex-1" />
        <ToneLabel tone={tone} className="shrink-0 text-[10px] font-medium" />
        <span className="shrink-0 font-mono text-[10px] text-faint">{formatCompact(table.estimatedRows)}</span>
        {across && <Ends column={TABLE_HANDLE} across />}
      </div>
      {columns.length > 0 && (
        <div className="pt-px">
          {columns.map((c) => <ColumnRow key={c.name} column={c} linked={across && linkedColumns.includes(c.name)} />)}
        </div>
      )}
      {/* Vertical: entrada arriba y salida abajo, en el borde de la tabla (no de la cabecera). */}
      {!across && <Ends column={TABLE_HANDLE} across={false} />}
      {(hiddenCount > 0 || canCollapse) && (
        <button
          type="button"
          onClick={onToggle}
          className="nodrag w-full cursor-pointer px-2.5 text-left text-[11px] text-muted hover:text-text"
          style={{ height: MORE_ROW_HEIGHT }}
        >
          {canCollapse ? common.showLess : txt.nodiTable.more(hiddenCount)}
        </button>
      )}
    </div>
  )
}
