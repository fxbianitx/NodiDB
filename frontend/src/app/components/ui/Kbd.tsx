import { cn } from '@/app/utils/cn'
import { formatShortcut } from '@/app/utils/platform'

interface KbdProps {
  /** Atajo neutral de plataforma, p. ej. "mod+shift+p" → ⌘⇧P en Mac, Ctrl+Shift+P en el resto. */
  shortcut: string
  className?: string
}

export default function Kbd({ shortcut, className }: KbdProps) {
  const keys = formatShortcut(shortcut)
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)}>
      {keys.map((k, i) => (
        <kbd
          key={`${k}-${i}`}
          className="inline-flex h-4 min-w-4 items-center justify-center rounded-[3px] border border-border bg-hover px-1 font-sans text-[10px] font-medium text-muted"
        >
          {k}
        </kbd>
      ))}
    </span>
  )
}
