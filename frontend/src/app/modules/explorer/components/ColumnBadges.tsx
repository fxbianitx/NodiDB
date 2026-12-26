import { Key, Link2 } from 'lucide-react'
import { Tooltip } from '@/app/components/ui'
import type { NodeMeta } from '../types/explorer.types'
import { common } from '@/app/i18n'

export default function ColumnBadges({ meta }: { meta: NodeMeta }) {
  const fk = meta.foreignKey
  return (
    <>
      {meta.isPrimaryKey && <Key size={11} className="shrink-0 text-warning" aria-label={common.primaryKey} />}
      {fk && (
        <Tooltip content={`→ ${fk.table}.${fk.column}`} side="right">
          <span className="inline-flex shrink-0"><Link2 size={11} className="text-info" aria-label={common.foreignKey} /></span>
        </Tooltip>
      )}
    </>
  )
}
