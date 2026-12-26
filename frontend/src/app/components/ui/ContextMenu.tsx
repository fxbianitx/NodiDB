import * as RC from '@radix-ui/react-context-menu'
import { useRef, type ReactNode } from 'react'
import { cn } from '@/app/utils/cn'
import type { MenuEntry } from './DropdownMenu'
import Kbd from './Kbd'
import { menuContent, menuItem } from './styles'

interface ContextMenuProps {
  children: ReactNode
  items: MenuEntry[]
}

/** Menú contextual (clic derecho) sobre `children`. */
export default function ContextMenu({ children, items }: ContextMenuProps) {
  const pending = useRef<(() => void) | undefined>(undefined)
  return (
    <RC.Root>
      <RC.Trigger asChild>{children}</RC.Trigger>
      <RC.Portal>
        <RC.Content
          collisionPadding={8}
          onCloseAutoFocus={(e) => {
            if (!pending.current) return
            e.preventDefault()
            pending.current()
            pending.current = undefined
          }}
          className={cn(menuContent, 'max-h-[var(--radix-context-menu-content-available-height)] overflow-y-auto')}
        >
          {items.map((it) =>
            it.separator ? (
              <RC.Separator key={it.id} className="my-1 h-px bg-border" />
            ) : (
              <RC.Item
                key={it.id}
                disabled={it.disabled}
                onSelect={it.opensField ? () => (pending.current = it.onSelect) : it.onSelect}
                className={cn(menuItem, it.danger && 'text-error')}
              >
                <span className="flex w-4 justify-center text-muted">{it.icon}</span>
                <span className="flex-1">{it.label}</span>
                {it.shortcut && <Kbd shortcut={it.shortcut} />}
              </RC.Item>
            ),
          )}
        </RC.Content>
      </RC.Portal>
    </RC.Root>
  )
}
