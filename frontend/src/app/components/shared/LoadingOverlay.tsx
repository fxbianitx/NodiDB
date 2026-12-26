import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { common } from '@/app/i18n'

interface Props {
  /** Texto bajo el spinner (p. ej. "Cargando filas…"). */
  label?: string
  /** Acciones bajo el texto (p. ej. Cancelar). */
  children?: ReactNode
}

/** Capa sobre el contenido mientras se recarga: atenúa lo que hay y muestra la ruedita. */
export default function LoadingOverlay({ label = common.loading, children }: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="loading-overlay absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-bg/70 backdrop-blur-[2px]"
    >
      <div className="flex items-center gap-2.5 rounded-lg border border-border bg-sidebar px-4 py-2.5 shadow-lg">
        <Loader2 size={16} className="animate-spin text-accent" />
        <span className="text-[length:var(--fs-ui-sm)] text-muted">{label}</span>
      </div>
      {children}
    </div>
  )
}
