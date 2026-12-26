import { MoreHorizontal } from 'lucide-react'
import { ConnectionDot } from '@/app/components/shared'
import { ContextMenu, DropdownMenu, IconButton, type MenuEntry } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { Connection, ConnectionStatus } from '../types/connection.types'
import { connectionAddress } from '../utils/connectionMapper'
import EngineBadge from './EngineBadge'
import StatusIndicator from './StatusIndicator'
import { txt } from '../i18n'

interface ConnectionRowProps {
  connection: Connection
  status: ConnectionStatus
  error?: string
  active: boolean
  menu: MenuEntry[]
  onSelect: () => void
  onOpen: () => void
}

export default function ConnectionRow({ connection: c, status, error, active, menu, onSelect, onOpen }: ConnectionRowProps) {
  return (
    <ContextMenu items={menu}>
      <div
        role="treeitem"
        aria-selected={active}
        tabIndex={0}
        onClick={onSelect}
        onDoubleClick={onOpen}
        onKeyDown={(e) => e.key === 'Enter' && onOpen()}
        className={cn(
          'group mx-1 flex cursor-default items-center gap-2 rounded px-2 py-1 outline-none',
          'focus-visible:ring-1 focus-visible:ring-accent',
          active ? 'bg-active' : 'hover:bg-hover',
        )}
      >
        <ConnectionDot color={c.color} />
        <EngineBadge engine={c.engine} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[length:var(--fs-ui)] leading-4">{c.name}</p>
          <p className="truncate font-mono text-[11px] leading-[14px] text-muted">{connectionAddress(c)}</p>
        </div>
        <StatusIndicator status={status} error={error} />
        <span className="opacity-0 focus-within:opacity-100 group-hover:opacity-100" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <DropdownMenu
            align="end"
            items={menu}
            trigger={
              <IconButton label={txt.connectionRow.optionsFor(c.name)} size="sm" className="h-5 w-5">
                <MoreHorizontal size={14} />
              </IconButton>
            }
          />
        </span>
      </div>
    </ContextMenu>
  )
}
