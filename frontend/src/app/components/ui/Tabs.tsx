import * as RT from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'
import { focusRing, type Size } from './styles'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
  disabled?: boolean
  content?: ReactNode
}

interface TabsProps {
  items: TabItem[]
  value: string
  onValueChange: (id: string) => void
  size?: Size
  className?: string
}

/** Pestañas de editor: la activa se funde con el contenido y lleva una línea de acento arriba. */
export default function Tabs({ items, value, onValueChange, size = 'md', className }: TabsProps) {
  return (
    <RT.Root value={value} onValueChange={onValueChange} className={cn('flex min-h-0 flex-col', className)}>
      <RT.List className={cn('flex shrink-0 items-end border-b border-border bg-sidebar', size === 'sm' ? 'h-7' : 'h-8')}>
        {items.map((t) => (
          <RT.Trigger
            key={t.id}
            value={t.id}
            disabled={t.disabled}
            className={cn(
              'relative -mb-px flex h-full cursor-pointer items-center gap-1.5 border-r border-border px-3',
              'text-muted transition-colors hover:bg-hover hover:text-text',
              'data-[state=active]:bg-bg data-[state=active]:text-text',
              'data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:top-0',
              'data-[state=active]:after:h-px data-[state=active]:after:bg-accent',
              'disabled:pointer-events-none disabled:opacity-50',
              size === 'sm' ? 'text-[length:var(--fs-ui-sm)]' : 'text-[length:var(--fs-ui)]',
              focusRing,
            )}
          >
            {t.icon}
            {t.label}
          </RT.Trigger>
        ))}
      </RT.List>
      {items.map(
        (t) =>
          t.content !== undefined && (
            <RT.Content key={t.id} value={t.id} className={cn('min-h-0 flex-1 outline-none')}>
              {t.content}
            </RT.Content>
          ),
      )}
    </RT.Root>
  )
}
