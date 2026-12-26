import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'

interface StatusBarProps {
  left: ReactNode
  right: ReactNode
  /** 'danger' pinta el segmento izquierdo con el rojo de error (aviso de producción), sea cual sea el acento del tema. */
  leftTone?: 'default' | 'danger'
}

export default function StatusBar({ left, right, leftTone = 'default' }: StatusBarProps) {
  return (
    <footer className="flex h-6 shrink-0 select-none items-stretch justify-between border-t border-border bg-sidebar text-[length:var(--fs-ui-sm)] text-muted">
      <div
        className={cn(
          'flex items-center gap-2 px-3',
          leftTone === 'danger' && 'bg-error-solid text-on-solid',
        )}
      >
        {left}
      </div>
      <div className="flex items-center gap-3 px-3">{right}</div>
    </footer>
  )
}
