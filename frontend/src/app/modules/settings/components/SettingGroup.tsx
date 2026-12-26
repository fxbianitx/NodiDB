import type { ReactNode } from 'react'

interface Props {
  title: string
  description?: string
  children: ReactNode
}

/** Bloque de ajustes con título: separa una sección larga en partes. */
export default function SettingGroup({ title, description, children }: Props) {
  return (
    <section className="pt-5 first:pt-1">
      <h3 className="section-label text-text">{title}</h3>
      {description && <p className="mt-0.5 text-[11px] text-muted">{description}</p>}
      <div className="mt-1">{children}</div>
    </section>
  )
}
