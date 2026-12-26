import { Columns3, ListTree } from 'lucide-react'
import { useMemo } from 'react'
import { EmptyState, GridSkeleton, LoadingOverlay } from '@/app/components/shared'
import type { TableDetails } from '@/app/modules/explorer'
import type { ResourceState } from '../../types/table-viewer.types'
import { ErrorBlock } from '../AsyncState'
import ColumnsTable from './ColumnsTable'
import IndexesTable from './IndexesTable'
import { SectionBand } from './structureTable'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

interface Props {
  details: ResourceState<TableDetails> & { reload: () => void }
  onOpenTable: (schema: string, table: string) => void
}

/** Columnas e índices como una sola hoja: dos tablas con el mismo estilo, cada una con su banda de título. */
export default function StructureView({ details, onOpenTable }: Props) {
  const indexes = details.data?.indexes
  const indexed = useMemo(() => new Set((indexes ?? []).filter((i) => !i.isPrimary).flatMap((i) => i.columns)), [indexes])
  if (details.status === 'error') return <ErrorBlock error={details.error} onRetry={details.reload} />
  if (!details.data) return <GridSkeleton columns={6} rows={8} rowNumbers={false} />
  if (details.data.columns.length === 0) return <EmptyState icon={Columns3} title={txt.structureView.noColumns} />
  return (
    <div className="relative h-full">
      <div className="h-full overflow-auto pb-6">
        <SectionBand icon={Columns3} title={common.columns} count={details.data.columns.length} first />
        <ColumnsTable columns={details.data.columns} indexed={indexed} onOpenTable={onOpenTable} />
        <SectionBand icon={ListTree} title={txt.structureView.indexes} count={details.data.indexes.length} />
        <IndexesTable indexes={details.data.indexes} />
      </div>
      {details.status === 'loading' && <LoadingOverlay label={txt.structureView.loadingStructure} />}
    </div>
  )
}
