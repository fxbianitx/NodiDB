import { Skeleton } from '@/app/components/ui'
import { common } from '@/app/i18n'

// Forma de un árbol típico: carpeta abierta con hijos y carpetas cerradas.
const SHAPE: { depth: number; w: string }[] = [
  { depth: 0, w: 'w-24' },
  { depth: 1, w: 'w-28' },
  { depth: 1, w: 'w-36' },
  { depth: 1, w: 'w-20' },
  { depth: 1, w: 'w-32' },
  { depth: 1, w: 'w-24' },
  { depth: 0, w: 'w-16' },
  { depth: 0, w: 'w-20' },
]

/** Esqueleto del explorador: filas con icono, sangría y anchos de nombre variados. */
export default function TreeSkeleton() {
  return (
    <div className="space-y-2 p-3" aria-busy="true" aria-label={common.treeSkeleton.loading}>
      {SHAPE.map((r, i) => (
        <div key={i} className="flex items-center gap-2" style={{ paddingLeft: r.depth * 16, opacity: 1 - i * 0.08 }}>
          <Skeleton className="size-3.5 shrink-0" />
          <Skeleton className={`h-3 ${r.w}`} />
          {r.depth > 0 && <Skeleton className="ml-auto h-2.5 w-6" />}
        </div>
      ))}
    </div>
  )
}
