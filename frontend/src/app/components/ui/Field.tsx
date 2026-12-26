import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'

interface FieldProps {
  label: string
  htmlFor?: string
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}

/** Etiqueta + control + mensaje de error/ayuda. */
export default function Field({ label, htmlFor, error, hint, className, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={htmlFor} className="text-[length:var(--fs-ui-sm)] text-muted">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-error">{error}</p>
      ) : (
        hint && <p className="text-[11px] text-faint">{hint}</p>
      )}
    </div>
  )
}
