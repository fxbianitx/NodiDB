import type { ReactNode } from 'react'
import type { FormSection } from '../../types/form.types'

interface Props {
  id: FormSection
  title: string
  description?: string
  children: ReactNode
}

/** Contenido de una pestaña del editor: título, explicación y campos. */
export default function EditorSection({ id, title, description, children }: Props) {
  return (
    <section id={`conn-panel-${id}`} role="tabpanel" aria-labelledby={`conn-tab-${id}`} className="mx-auto max-w-[640px] px-8 py-6">
      <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-text">{title}</h2>
      {description && <p className="mb-5 mt-0.5 text-[12px] text-muted">{description}</p>}
      {children}
    </section>
  )
}
