import type { ReactNode } from 'react'
import { cn } from '@/app/utils/cn'
import { SUB_TABS } from '../constants/viewer.constants'
import type { TableSubTab } from '../types/table-viewer.types'

interface Props {
  value: TableSubTab
  onChange: (t: TableSubTab) => void
  /** Acciones alineadas a la derecha (Refrescar, Ver en diagrama…). */
  actions?: ReactNode
}

/** Sub-pestañas de la tabla (Datos, Estructura, Relaciones, DDL) y sus acciones. */
export default function SubTabs({ value, onChange, actions }: Props) {
  return (
    <div className="flex h-9 shrink-0 items-stretch justify-between gap-2 border-b border-border px-2">
      <div role="tablist" className="flex">
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === value}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative cursor-pointer px-3 text-[length:var(--fs-ui)] outline-none transition-colors hover:text-text focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
              t.id === value ? 'text-text after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-accent' : 'text-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {actions && <div className="flex items-center">{actions}</div>}
    </div>
  )
}
