import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Celdas compartidas por las tablas de la pestaña Estructura: columnas e índices se ven como una sola hoja. */
export const th = 'section-label h-7 px-3 text-left font-medium'
export const td = 'h-7 px-3'
export const row = 'border-b border-border hover:bg-hover'
export const none = <span className="text-faint">—</span>

/** Banda de título de cada bloque (Columnas, Índices), del mismo alto que las filas. */
export function SectionBand({ icon: Icon, title, count, first = false }: { icon: LucideIcon; title: string; count: number; first?: boolean }) {
  return (
    <div className={first ? 'flex h-8 items-center gap-2 border-b border-border bg-sidebar px-3' : 'mt-6 flex h-8 items-center gap-2 border-y border-border bg-sidebar px-3'}>
      <Icon size={13} className="text-muted" />
      <h3 className="section-label text-text">{title}</h3>
      <span className="rounded bg-active px-1.5 font-mono text-[11px] text-muted tabular-nums">{count}</span>
    </div>
  )
}

/** Cabecera de tabla; fija al desplazar dentro de su bloque. */
export function Head({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-[1] bg-bg">
      <tr className="border-b border-border">{children}</tr>
    </thead>
  )
}
