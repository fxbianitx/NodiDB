import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton, Select, Tooltip } from '@/app/components/ui'
import type { TableSummary } from '@/app/modules/explorer'
import { formatBytes, formatNumber, withDecimalMark } from '@/app/utils/format'
import { PAGE_SIZES } from '../../constants/viewer.constants'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'
import type { RowTotal } from '../../types/table-viewer.types'

interface Props {
  /** Tipo y tamaño de la tabla (antes en la cabecera). */
  summary: TableSummary | null
  /** Aún no hay filas, o la carga falló y las de antes ya no se ven. */
  failed: boolean
  from: number
  to: number
  /** `null`: aún no se sabe. */
  total: RowTotal | null
  counting: boolean
  onCountAll: () => void
  /** Mientras se cuentan todas. */
  onStopCounting: (() => void) | null
  pageSize: number
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  onPageSize: (n: number) => void
}

const LINK = 'rounded-sm font-sans text-info hover:underline'
const KIND = { get view() { return common.view }, get materialized_view() { return txt.pagination.materializedView } } as const

function rowsText({ failed, from, to, total, counting }: Props): string {
  if (failed) return '—'
  if (to === 0) return txt.pagination.noRows
  const range = [formatNumber(from), formatNumber(to)] as const
  if (counting) return txt.pagination.rowsCounting(...range)
  if (!total) return txt.pagination.rows(...range)
  if (total.kind === 'exact') return txt.pagination.rowsOf(...range, formatNumber(total.rows))
  if (total.kind === 'estimate' && total.rows >= to) return txt.pagination.rowsOf(...range, `~${formatNumber(total.rows)}`)
  return txt.pagination.rowsOfMoreThan(...range, formatNumber(Math.max(total.rows, to)))
}

export default function Pagination(p: Props) {
  const uncounted = !p.failed && !p.counting && p.to > 0 && p.total !== null && p.total.kind !== 'exact'
  return (
    <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-sidebar px-2 text-[length:var(--fs-ui-sm)] text-muted">
      <span className="flex min-w-0 items-center gap-1.5 truncate font-mono">
        {p.summary && p.summary.kind !== 'table' && <span className="font-sans text-info">{KIND[p.summary.kind]} ·</span>}
        <span>{rowsText(p)}</span>
        {p.onStopCounting && <button type="button" className={LINK} onClick={p.onStopCounting}>{common.cancel}</button>}
        {uncounted && (
          <Tooltip content={txt.pagination.countAllHint}>
            <button type="button" className={LINK} onClick={p.onCountAll}>{txt.pagination.countAll}</button>
          </Tooltip>
        )}
        {p.summary && p.summary.sizeBytes > 0 && <span className="text-faint">· {withDecimalMark(formatBytes(p.summary.sizeBytes))}</span>}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <Select size="sm" className="w-auto shrink-0 whitespace-nowrap" aria-label={txt.pagination.pageSize} value={String(p.pageSize)} onValueChange={(v) => p.onPageSize(Number(v))} options={PAGE_SIZES.map((n) => ({ value: String(n), label: txt.pagination.perPage(formatNumber(n)) }))} />
        <IconButton label={txt.pagination.previousPage} size="sm" disabled={!p.hasPrev} onClick={p.onPrev}><ChevronLeft size={14} /></IconButton>
        <IconButton label={txt.pagination.nextPage} size="sm" disabled={!p.hasNext} onClick={p.onNext}><ChevronRight size={14} /></IconButton>
      </div>
    </footer>
  )
}
