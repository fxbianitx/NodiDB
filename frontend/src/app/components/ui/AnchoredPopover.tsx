import * as RP from '@radix-ui/react-popover'
import type { ReactNode } from 'react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
  side?: 'right' | 'bottom'
}

/**
 * Popover controlado, anclado al elemento padre (que debe ser `relative`).
 * Se coloca DENTRO de la fila para no competir con otros `asChild` (menú contextual).
 */
export default function AnchoredPopover({ open, onOpenChange, children, side = 'right' }: Props) {
  return (
    <RP.Root open={open} onOpenChange={onOpenChange}>
      <RP.Anchor asChild>
        <span aria-hidden className="pointer-events-none absolute inset-0" />
      </RP.Anchor>
      <RP.Portal>
        <RP.Content
          side={side}
          align="start"
          sideOffset={8}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[420px] max-w-[80vw] overflow-y-auto rounded-md border border-border bg-panel p-0 text-text shadow-[var(--shadow-popover)] outline-none"
        >
          {children}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  )
}
