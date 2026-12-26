import { FileCode, Home, Network, Pin, Settings, Table2, X, type LucideIcon } from 'lucide-react'
import type { DragEvent, MouseEvent } from 'react'
import { ConnectionDot } from '@/app/components/shared'
import { ContextMenu, type MenuEntry } from '@/app/components/ui'
import type { ConnectionColor } from '@/app/context/connection/connection.types'
import { useUnsavedRows } from '@/app/modules/table-viewer'
import { cn } from '@/app/utils/cn'
import type { Tab, TabKind } from '../types/tab.types'
import { txt } from '../i18n'
import { tabTitle } from '../utils/tabUtils'

const ICONS: Record<TabKind, LucideIcon> = { query: FileCode, table: Table2, settings: Settings, welcome: Home, er: Network }

interface DndProps {
  draggable: boolean
  onDragStart: (e: DragEvent) => void
  onDragOver: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
  onDragEnd: () => void
}

interface TabItemProps {
  tab: Tab
  active: boolean
  dropTarget: boolean
  connectionColor?: ConnectionColor
  menu: MenuEntry[]
  dnd: DndProps
  onActivate: () => void
  onClose: () => void
}

export default function TabItem({ tab, active, dropTarget, connectionColor, menu, dnd, onActivate, onClose }: TabItemProps) {
  const title = tabTitle(tab)
  const Icon = ICONS[tab.kind]
  // Tablas: marcadas mientras tengan filas editadas sin guardar.
  const unsaved = useUnsavedRows(tab.kind === 'table' ? tab.payload : undefined) > 0
  const dirty = tab.isDirty || unsaved
  const marked = dirty || tab.isPinned
  // Dirty/fijada: indicador por defecto que se convierte en X al pasar el ratón.
  const closeVisibility = marked || !active ? 'hidden group-hover/tab:flex' : 'flex'

  const onAuxDown = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault()
  }
  const onAuxClick = (e: MouseEvent) => {
    if (e.button === 1) onClose()
  }

  return (
    <ContextMenu items={menu}>
      <div
        role="tab"
        aria-selected={active}
        tabIndex={0}
        data-tab-id={tab.id}
        title={title}
        onClick={onActivate}
        onMouseDown={onAuxDown}
        onAuxClick={onAuxClick}
        onKeyDown={(e) => e.key === 'Enter' && onActivate()}
        {...dnd}
        className={cn(
          'group/tab relative z-10 flex h-full max-w-[180px] shrink-0 cursor-pointer items-center gap-2 border-r border-border pl-3 pr-1.5 text-[length:var(--fs-ui)]',
          'outline-none transition-colors focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
          active ? 'bg-bg text-text' : 'bg-sidebar text-muted hover:bg-hover hover:text-text',
          dropTarget && 'shadow-[inset_2px_0_0_var(--accent)]',
        )}
      >
        {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
        <Icon size={14} className="shrink-0" />
        {connectionColor && <ConnectionDot color={connectionColor} />}
        <span className={cn('truncate', tab.kind === 'table' && 'font-mono text-[length:var(--fs-ui-sm)]')}>{title}</span>
        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
          {marked && (
            <span className="group-hover/tab:hidden">
              {dirty ? <span className={cn('block h-2 w-2 rounded-full', unsaved ? 'bg-warning' : 'bg-text')} title={unsaved ? txt.tabItem.unsavedRows : undefined} /> : <Pin size={11} />}
            </span>
          )}
          <button
            type="button"
            aria-label={txt.tabItem.close(title)}
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
            className={cn('h-5 w-5 items-center justify-center rounded hover:bg-active', closeVisibility)}
          >
            <X size={13} />
          </button>
        </span>
      </div>
    </ContextMenu>
  )
}
