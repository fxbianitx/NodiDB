import { cn } from '@/app/utils/cn'
import { getEngine } from '../engines/registry'
import type { DbEngine } from '../types/connection.types'

/** Insignia propia del motor (texto blanco sobre su color; sin logos oficiales). */
export default function EngineBadge({ engine, size = 'sm', className }: { engine: DbEngine; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const m = getEngine(engine)
  return (
    <span
      title={m.name}
      style={{ backgroundColor: m.color }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[3px] font-mono font-bold text-on-solid',
        size === 'lg' ? 'h-9 w-9 rounded-md text-[13px]' : size === 'md' ? 'h-6 w-8 text-[11px]' : 'h-4 w-[22px] text-[9px]',
        className,
      )}
    >
      {m.badge}
    </span>
  )
}
