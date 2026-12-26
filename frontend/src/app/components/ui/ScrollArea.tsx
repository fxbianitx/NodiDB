import * as RS from '@radix-ui/react-scroll-area'
import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'

interface ScrollAreaProps {
  children: ReactNode
  className?: string
  /** Muestra también la barra horizontal (tablas anchas). */
  horizontal?: boolean
}

const bar = 'flex touch-none select-none p-0.5 transition-colors'
const thumb = 'relative flex-1 rounded-full bg-border hover:bg-faint'

export default function ScrollArea({ children, className, horizontal }: ScrollAreaProps) {
  return (
    <RS.Root className={cn('overflow-hidden', className)}>
      <RS.Viewport className="h-full w-full">{children}</RS.Viewport>
      <RS.Scrollbar orientation="vertical" className={cn(bar, 'w-2.5')}>
        <RS.Thumb className={thumb} />
      </RS.Scrollbar>
      {horizontal && (
        <RS.Scrollbar orientation="horizontal" className={cn(bar, 'h-2.5 flex-col')}>
          <RS.Thumb className={thumb} />
        </RS.Scrollbar>
      )}
      <RS.Corner />
    </RS.Root>
  )
}
