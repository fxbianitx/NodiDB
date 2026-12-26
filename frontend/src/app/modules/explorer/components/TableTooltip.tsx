import { formatBytes, formatNumber } from '@/app/utils/format'
import type { NodeMeta } from '../types/explorer.types'
import { txt } from '../i18n'

export default function TableTooltip({ name, meta }: { name: string; meta: NodeMeta }) {
  return (
    <div className="max-w-64 space-y-0.5">
      <p className="font-mono text-[length:var(--fs-ui-sm)] font-medium">{meta.schema}.{name}</p>
      <p className="text-muted">
        {txt.tableTooltip.rows(formatNumber(meta.estimatedRows ?? 0))}
        {meta.sizeBytes ? ` · ${formatBytes(meta.sizeBytes)}` : ''}
      </p>
      {meta.comment && <p className="text-muted">{meta.comment}</p>}
    </div>
  )
}
