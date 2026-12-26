import type { LucideIcon } from 'lucide-react'
import { Tooltip } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'

export interface ActivityItem {
  id: string
  label: string
  icon: LucideIcon
  shortcut: string
}

interface ActivityBarProps {
  items: ActivityItem[]
  bottomItems: ActivityItem[]
  activeId: string | null
  onSelect: (id: string) => void
}

function ActivityButton({ item, active, onSelect }: { item: ActivityItem; active: boolean; onSelect: (id: string) => void }) {
  return (
    <Tooltip content={item.label} shortcut={item.shortcut} side="right">
      <button
        type="button"
        aria-label={item.label}
        aria-pressed={active}
        onClick={() => onSelect(item.id)}
        className={cn(
          'relative flex h-12 w-full cursor-pointer items-center justify-center outline-none transition-colors',
          'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
          active ? 'text-text' : 'text-muted hover:text-text',
        )}
      >
        {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
        <item.icon size={20} strokeWidth={1.6} />
      </button>
    </Tooltip>
  )
}

export default function ActivityBar({ items, bottomItems, activeId, onSelect }: ActivityBarProps) {
  return (
    <nav className="flex w-12 shrink-0 flex-col justify-between border-r border-border bg-sidebar">
      <div>
        {items.map((i) => (
          <ActivityButton key={i.id} item={i} active={i.id === activeId} onSelect={onSelect} />
        ))}
      </div>
      <div>
        {bottomItems.map((i) => (
          <ActivityButton key={i.id} item={i} active={false} onSelect={onSelect} />
        ))}
      </div>
    </nav>
  )
}
