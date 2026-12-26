import type { ConnectionColor } from '@/app/context/connection/connection.types'
import { cn } from '@/app/utils/cn'
import { connectionColorVar } from '@/app/utils/connection'

export default function ConnectionDot({ color, className }: { color: ConnectionColor; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full', className)}
      style={{ backgroundColor: connectionColorVar(color) }}
    />
  )
}
