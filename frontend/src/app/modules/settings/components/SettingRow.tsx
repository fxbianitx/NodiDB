import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'

interface Props {
  label: string
  description?: string
  /** Opción que no aplica ahora (p. ej. la fija un estilo): se ve atenuada y no se puede cambiar. */
  disabled?: boolean
  children: ReactNode
}

export default function SettingRow({ label, description, disabled, children }: Props) {
  return (
    <div className={cn('flex items-center justify-between gap-6 border-b border-border py-3', disabled && 'opacity-45')} aria-disabled={disabled || undefined}>
      <div className="min-w-0">
        <p className="text-[length:var(--fs-ui)] font-medium">{label}</p>
        {description && <p className="mt-0.5 text-[11px] text-muted">{description}</p>}
      </div>
      <div className={cn('shrink-0', disabled && 'pointer-events-none')} inert={disabled || undefined}>{children}</div>
    </div>
  )
}
