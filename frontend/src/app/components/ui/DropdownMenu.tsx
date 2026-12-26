import * as RM from '@radix-ui/react-dropdown-menu'
import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'
import Kbd from './Kbd'
import { menuContent, menuItem } from './styles'

export interface MenuEntry {
  id: string
  label: string
  icon?: ReactNode
  shortcut?: string
  checked?: boolean
  danger?: boolean
  disabled?: boolean
  /** No cierra el menú al seleccionar (casillas múltiples). */
  keepOpen?: boolean
  separator?: boolean
  /** Queda fijo al pie, fuera de la zona con scroll (p. ej. «Mostrar todas» tras una lista larga). */
  pinned?: boolean
  /** Abre un campo para escribir: se ejecuta con el menú ya cerrado, que si no se queda con el foco (solo menú contextual). */
  opensField?: boolean
  onSelect?: () => void
}

interface DropdownMenuProps {
  trigger: ReactNode
  items: MenuEntry[]
  align?: 'start' | 'end'
}

function renderEntry(it: MenuEntry) {
  return it.separator ? (
    <RM.Separator key={it.id} className="my-1 h-px bg-border" />
  ) : (
    <RM.Item
      key={it.id}
      disabled={it.disabled}
      onSelect={(e) => {
        if (it.keepOpen) e.preventDefault()
        it.onSelect?.()
      }}
      className={cn(menuItem, it.danger && 'text-error')}
    >
      <span className="flex w-4 justify-center text-muted">{it.icon}</span>
      <span className="flex-1">{it.label}</span>
      {it.checked && <Check size={13} className="text-accent-text" />}
      {it.shortcut && <Kbd shortcut={it.shortcut} />}
    </RM.Item>
  )
}

export default function DropdownMenu({ trigger, items, align = 'start' }: DropdownMenuProps) {
  const pinned = items.filter((it) => it.pinned && !it.separator)
  const scrolling = items.filter((it) => !it.pinned)
  return (
    <RM.Root>
      <RM.Trigger asChild>{trigger}</RM.Trigger>
      <RM.Portal>
        {/* Nunca más alto que el espacio libre en la ventana: lo que no cabe se desplaza con scroll. */}
        <RM.Content
          align={align}
          sideOffset={4}
          collisionPadding={8}
          className={cn(menuContent, 'flex max-h-[var(--radix-dropdown-menu-content-available-height)] flex-col')}
        >
          <div className="-mx-1 min-h-0 overflow-y-auto px-1">{scrolling.map(renderEntry)}</div>
          {pinned.length > 0 && (
            <div className="shrink-0">
              <RM.Separator className="my-1 h-px bg-border" />
              {pinned.map(renderEntry)}
            </div>
          )}
        </RM.Content>
      </RM.Portal>
    </RM.Root>
  )
}
