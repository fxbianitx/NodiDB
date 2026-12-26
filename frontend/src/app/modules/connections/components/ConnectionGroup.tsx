import { ChevronRight, Folder, X } from 'lucide-react'
import { IconButton } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { Connection } from '../types/connection.types'
import { txt } from '../i18n'

interface ConnectionGroupProps {
  folder: string
  items: Connection[]
  collapsed: boolean
  onToggle: () => void
  /** Solo en carpetas vacías. */
  onRemove?: () => void
  children: React.ReactNode
}

export default function ConnectionGroup({ folder, items, collapsed, onToggle, onRemove, children }: ConnectionGroupProps) {
  return (
    <div role="group" aria-label={folder}>
      <div className="group/folder flex items-center">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-2 text-left outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <ChevronRight size={12} className={cn('shrink-0 text-muted transition-transform', !collapsed && 'rotate-90')} />
          <Folder size={13} className="shrink-0 text-muted" />
          <span className="section-label flex-1 truncate">{folder}</span>
          <span className="font-mono text-[11px] text-faint">{items.length}</span>
        </button>
        {onRemove && (
          <IconButton size="sm" label={txt.homeSidebar.deleteEmptyFolder} className="mr-1 opacity-0 focus-visible:opacity-100 group-hover/folder:opacity-100" onClick={onRemove}>
            <X size={12} />
          </IconButton>
        )}
      </div>
      {!collapsed && children}
    </div>
  )
}
