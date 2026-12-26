import type { ReactNode } from 'react'

interface SidePanelProps {
  title: string
  /** Botones de acción que rellena cada vista. */
  actions?: ReactNode
  children: ReactNode
}

export default function SidePanel({ title, actions, children }: SidePanelProps) {
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-9 shrink-0 items-center justify-between pl-3 pr-1.5">
        <h2 className="section-label truncate text-text">{title}</h2>
        <div className="flex items-center gap-0.5">{actions}</div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  )
}
