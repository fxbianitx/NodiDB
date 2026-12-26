import type { ThemeId } from '@/app/context/theme/themes.registry'
import { cn } from '@/app/utils/cn'

const SWATCHES = ['bg-bg', 'bg-sidebar', 'bg-accent', 'bg-[var(--syn-keyword)]', 'bg-[var(--syn-string)]']

/** Muestra de un tema (fondos, acento y dos colores de sintaxis), pintada con sus propias variables. */
export default function ThemeSwatches({ id, className }: { id: ThemeId; className?: string }) {
  return (
    <span data-theme={id} aria-hidden className={cn('flex shrink-0 overflow-hidden rounded-[3px] border border-border', className)}>
      {SWATCHES.map((c) => (
        <i key={c} className={cn('h-3 w-[7px]', c)} />
      ))}
    </span>
  )
}
