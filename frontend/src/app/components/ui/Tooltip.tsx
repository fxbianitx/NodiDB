import * as RT from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import Kbd from './Kbd'

interface TooltipProps {
  content: ReactNode
  shortcut?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  children: ReactNode
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <RT.Provider delayDuration={400}>{children}</RT.Provider>
}

export default function Tooltip({ content, shortcut, side = 'bottom', children }: TooltipProps) {
  return (
    <RT.Root>
      <RT.Trigger asChild>{children}</RT.Trigger>
      <RT.Portal>
        <RT.Content
          side={side}
          sideOffset={6}
          className="z-50 flex items-center gap-2 rounded border border-border bg-panel px-2 py-1 text-[length:var(--fs-ui-sm)] text-text"
        >
          {content}
          {shortcut && <Kbd shortcut={shortcut} />}
        </RT.Content>
      </RT.Portal>
    </RT.Root>
  )
}
