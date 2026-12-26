import { Skeleton } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'

interface Props {
  rows?: number
  /** Clase de altura de cada fila (h-5, h-8…). */
  rowClassName?: string
  className?: string
}

/** Esqueleto de lista para estados de carga (nunca pantallas en blanco). */
export default function ListSkeleton({ rows = 4, rowClassName = 'h-8', className }: Props) {
  return (
    <div className={cn('space-y-2 p-3', className)} aria-busy="true" aria-label={common.listSkeleton.loading}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn('w-full', rowClassName)} style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  )
}
