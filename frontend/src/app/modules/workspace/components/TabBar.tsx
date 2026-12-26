import { Plus } from 'lucide-react'
import type { ConnectionColor } from '@/app/context/connection/connection.types'
import { IconButton, type MenuEntry } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { useTabDnd } from '../hooks/useTabDnd'
import { useTabScroll } from '../hooks/useTabScroll'
import type { Tab } from '../types/tab.types'
import TabItem from './TabItem'
import { common } from '@/app/i18n'

interface TabBarProps {
  tabs: Tab[]
  activeTabId: string | null
  colorFor: (tab: Tab) => ConnectionColor | undefined
  menuFor: (tab: Tab) => MenuEntry[]
  onActivate: (id: string) => void
  onClose: (id: string) => void
  onReorder: (fromId: string, toId: string) => void
  onNewQuery: () => void
}

export default function TabBar({ tabs, activeTabId, colorFor, menuFor, onActivate, onClose, onReorder, onNewQuery }: TabBarProps) {
  const { ref, onWheel } = useTabScroll(activeTabId)
  const dnd = useTabDnd(onReorder)

  return (
    <div className="relative flex h-9 shrink-0 bg-sidebar">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-border" />
      <div
        ref={ref}
        role="tablist"
        onWheel={onWheel}
        className="flex min-w-0 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => (
          <TabItem
            key={tab.id}
            tab={tab}
            active={tab.id === activeTabId}
            dropTarget={dnd.overId === tab.id && dnd.dragId !== tab.id}
            connectionColor={colorFor(tab)}
            menu={menuFor(tab)}
            dnd={dnd.bind(tab.id)}
            onActivate={() => onActivate(tab.id)}
            onClose={() => onClose(tab.id)}
          />
        ))}
      </div>
      <div className="flex shrink-0 items-center px-1">
        <IconButton label={common.newQuery} size="sm" onClick={onNewQuery} shortcut={SHORTCUTS.newQuery}>
            <Plus size={15} />
          </IconButton>
      </div>
    </div>
  )
}
