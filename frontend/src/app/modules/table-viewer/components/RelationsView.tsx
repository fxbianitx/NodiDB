import { Link2Off, Network } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import { Button } from '@/app/components/ui'
import type { RelationInfo, TableDetails } from '@/app/modules/explorer'
import type { ResourceState } from '../types/table-viewer.types'
import { parseQualifiedName } from '../utils/viewSql'
import { mergeCompositeKeys } from '../utils/compositeKeys'
import { ErrorBlock, LoadingBlock } from './AsyncState'
import RelationCard from './RelationCard'
import { txt } from '../i18n'

interface Props {
  details: ResourceState<TableDetails> & { reload: () => void }
  onOpenTable: (schema: string, table: string) => void
  onOpenDiagram?: () => void
}

function Section({ title, empty, items, otherSide, onOpenTable }: { title: string; empty: string; items: RelationInfo[]; otherSide: 'toTable' | 'fromTable'; onOpenTable: Props['onOpenTable'] }) {
  return (
    <section className="space-y-2">
      <h3 className="section-label">{title} <span className="font-mono text-faint">({items.length})</span></h3>
      {items.length === 0 ? <p className="text-[length:var(--fs-ui-sm)] text-muted">{empty}</p> : items.map((r) => (
        <RelationCard key={`${r.constraintName}:${r.fromTable}:${r.toTable}`} relation={r} onOpen={() => { const t = parseQualifiedName(r[otherSide]); onOpenTable(t.schema, t.table) }} />
      ))}
    </section>
  )
}

export default function RelationsView({ details, onOpenTable, onOpenDiagram }: Props) {
  if (details.status === 'error') return <ErrorBlock error={details.error} onRetry={details.reload} />
  if (!details.data) return <LoadingBlock />
  const { relationsOut, relationsIn } = details.data
  if (relationsOut.length === 0 && relationsIn.length === 0)
    return <EmptyState icon={Link2Off} title={txt.relationsView.noRelationships} description={txt.relationsView.thisTableHasNoForeign} />
  return (
    <div className="h-full overflow-auto p-4">
      {onOpenDiagram && (
        <div className="mb-4 flex justify-end">
          <Button size="sm" onClick={onOpenDiagram}><Network size={12} />{txt.relationsView.viewInDiagram}</Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-6">
        <Section title={txt.relationsView.thisTableReferences} empty={txt.relationsView.referencesNone} items={mergeCompositeKeys(relationsOut)} otherSide="toTable" onOpenTable={onOpenTable} />
        <Section title={txt.relationsView.referencedBy} empty={txt.relationsView.noneReferenceIt} items={mergeCompositeKeys(relationsIn)} otherSide="fromTable" onOpenTable={onOpenTable} />
      </div>
    </div>
  )
}
