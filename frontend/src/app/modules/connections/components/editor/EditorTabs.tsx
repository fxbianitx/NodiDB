import { cn } from '@/app/utils/cn'
import type { FormSection } from '../../types/form.types'
import { txt } from '../../i18n'

export interface EditorTab {
  id: FormSection
  label: string
  hasError: boolean
  /** Resumen corto a la derecha de la etiqueta (p. ej. «Activado» en SSH). */
  badge?: string
}

interface Props {
  tabs: EditorTab[]
  value: FormSection
  onChange: (id: FormSection) => void
}

/** Pestañas del editor de conexión: subrayadas, con un punto rojo si la pestaña tiene errores. */
export default function EditorTabs({ tabs, value, onChange }: Props) {
  return (
    <div role="tablist" aria-label={txt.editorTabs.connectionSections} className="flex shrink-0 gap-1 border-b border-border px-6">
      {tabs.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`conn-tab-${t.id}`}
            aria-selected={active}
            aria-controls={`conn-panel-${t.id}`}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative -mb-px flex h-9 cursor-pointer items-center gap-1.5 border-b-2 px-2.5 text-[length:var(--fs-ui)] outline-none transition-colors focus-visible:bg-hover',
              active ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text',
            )}
          >
            {t.label}
            {t.badge && <span className="rounded bg-hover px-1 text-[10.5px] text-muted">{t.badge}</span>}
            {t.hasError && <span aria-label={txt.editorTabs.hasErrors} className="size-1.5 rounded-full bg-error" />}
          </button>
        )
      })}
    </div>
  )
}
