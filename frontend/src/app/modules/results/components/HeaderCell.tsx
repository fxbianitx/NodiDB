import type { Header } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, KeyRound, Link2, LockKeyhole, MoreHorizontal } from 'lucide-react'
import { ContextMenu, DropdownMenu, IconButton, type MenuEntry } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { GridColumn } from '../types/results.types'
import { isSecretColumn } from '../utils/secretColumn'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  header: Header<unknown[], unknown>
  column: GridColumn
  menu: MenuEntry[]
  onSort: () => void
  onSelectColumn: () => void
  onAutoFit: () => void
}

export default function HeaderCell({ header, column, menu, onSort, onSelectColumn, onAutoFit }: Props) {
  const sorted = header.column.getIsSorted()
  const secret = isSecretColumn(column.name)
  const pk = Boolean(column.isPrimaryKey)
  const fk = column.foreignKey
  // Clave primaria (ámbar) y foránea (azul): icono, nombre y fondo de la cabecera; la PK manda si es ambas.
  const keyTone = pk ? 'pk' : fk ? 'fk' : null
  return (
    <ContextMenu items={menu}>
      <div
        role="columnheader"
        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
        tabIndex={0}
        onClick={(e) => (e.metaKey || e.ctrlKey ? onSelectColumn() : onSort())}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          e.stopPropagation()
          if (e.metaKey || e.ctrlKey) onSelectColumn()
          else onSort()
        }}
        className={cn(
          'group/head relative flex h-full shrink-0 cursor-pointer items-center justify-between gap-1 overflow-hidden border-r border-border px-2 outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
          keyTone === 'pk' && 'bg-cell-pk/10 shadow-[inset_0_-2px_0_var(--cell-pk)]',
          keyTone === 'fk' && 'bg-er-parent/10 shadow-[inset_0_-2px_0_var(--er-parent)]',
        )}
        style={{ width: header.getSize() }}
        title={[pk && common.primaryKey, fk && txt.headerCell.foreignKey(fk.table, fk.column)].filter(Boolean).join(' · ') || undefined}
      >
        <div className="min-w-0 leading-tight">
          <p className="flex items-center gap-1 truncate text-[length:var(--fs-ui-sm)] font-medium text-text">
            {pk && <KeyRound size={11} aria-label={common.primaryKey} className="shrink-0 text-cell-pk" />}
            {fk && <Link2 size={11} aria-label={txt.headerCell.foreignKeyTo(fk.table)} className="shrink-0 text-er-parent" />}
            {secret && <LockKeyhole size={11} aria-label={common.password} className="shrink-0 text-cell-secret" />}
            <span className={cn('truncate', secret ? 'text-cell-secret' : keyTone === 'pk' ? 'text-cell-pk' : keyTone === 'fk' && 'text-er-parent')}>{column.name}</span>
            {sorted === 'asc' && <ArrowUp size={11} className="shrink-0 text-accent-text" />}
            {sorted === 'desc' && <ArrowDown size={11} className="shrink-0 text-accent-text" />}
          </p>
          <p className="truncate font-mono text-[10px] text-faint">{column.dataType}</p>
        </div>
        <span className={cn('shrink-0 opacity-0 group-hover/head:opacity-100')} onClick={(e) => e.stopPropagation()}>
          <DropdownMenu
            align="end"
            items={menu}
            trigger={<IconButton label={txt.headerCell.optionsFor(column.name)} size="sm" className="h-5 w-5"><MoreHorizontal size={13} /></IconButton>}
          />
        </span>
        <div
          role="separator"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            e.stopPropagation()
            onAutoFit()
          }}
          onMouseDown={header.getResizeHandler()}
          onTouchStart={header.getResizeHandler()}
          className={cn('absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none select-none hover:bg-accent', header.column.getIsResizing() && 'bg-accent')}
        />
      </div>
    </ContextMenu>
  )
}
