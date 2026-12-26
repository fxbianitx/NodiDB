import { Skeleton } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'

interface Props {
  /** Nº de columnas esperadas (si ya se conocen, el esqueleto tiene la misma forma). */
  columns?: number
  rows?: number
  /** Columna estrecha de nº de fila, como la rejilla de resultados. */
  rowNumbers?: boolean
  className?: string
}

// Anchos variados pero estables entre renders: parece contenido real sin "bailar".
const WIDTHS = ['w-3/5', 'w-4/5', 'w-2/5', 'w-11/12', 'w-1/2', 'w-3/4', 'w-1/3', 'w-2/3']
const width = (row: number, col: number) => WIDTHS[(row * 3 + col * 5) % WIDTHS.length]

/** Esqueleto de tabla: cabecera + filas que se desvanecen; ocupa todo el alto disponible. */
export default function GridSkeleton({ columns = 6, rows = 24, rowNumbers = true, className }: Props) {
  const cols = Math.min(Math.max(columns, 1), 12)
  const template = `${rowNumbers ? '48px ' : ''}repeat(${cols}, minmax(96px, 1fr))`
  return (
    <div className={cn('h-full overflow-hidden', className)} aria-busy="true" aria-label={common.gridSkeleton.loading}>
      <div className="grid h-9 items-center gap-x-4 border-b border-border bg-sidebar px-3" style={{ gridTemplateColumns: template }}>
        {rowNumbers && <span />}
        {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn('h-3', c % 2 ? 'w-2/3' : 'w-1/2')} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="grid h-7 items-center gap-x-4 border-b border-border/60 px-3"
          style={{ gridTemplateColumns: template, opacity: Math.max(0.15, 1 - r * 0.045) }}
        >
          {rowNumbers && <Skeleton className="h-2.5 w-5 justify-self-end" />}
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={cn('h-2.5', width(r, c))} />)}
        </div>
      ))}
    </div>
  )
}
