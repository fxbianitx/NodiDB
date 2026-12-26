import { ReactFlowProvider } from '@xyflow/react'
import { Network } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import { DbErrorState } from '@/app/modules/db-messages'
import { Skeleton } from '@/app/components/ui'
import ErDiagram from '../components/ErDiagram'
import type { ErDiagramHandlers } from '../hooks/useErDiagram'
import { useSchemaGraph } from '../hooks/useSchemaGraph'
import type { ErTarget } from '../types/er.types'
import { txt } from '../i18n'

interface Props extends ErDiagramHandlers {
  target: ErTarget
}

/** Contenido de una pestaña de tipo "er". */
export default function ErDiagramPage({ target, ...handlers }: Props) {
  const { state, reload } = useSchemaGraph(target)

  if (state.status === 'loading') {
    return (
      <div className="flex h-full flex-wrap content-start gap-6 p-8" aria-busy="true" aria-label={txt.erDiagramPage.loadingDiagram}>
        {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-36 w-60" />)}
      </div>
    )
  }
  if (state.status === 'error') return <DbErrorState error={state.error} onRetry={reload} />
  if (state.graph.tables.length === 0)
    return <EmptyState icon={Network} title={txt.erDiagramPage.thisSchemaHasNoTables} description={txt.erDiagramPage.thereAreNoTablesIn(target.schema)} />

  return (
    <ReactFlowProvider>
      <ErDiagram
        key={`${target.connectionId}|${target.database}|${target.schema}|${target.focusTable ?? ''}|${target.diagramId ?? ''}`}
        target={target}
        graph={state.graph}
        saved={state.saved}
        diagram={state.diagram}
        onReload={reload}
        {...handlers}
      />
    </ReactFlowProvider>
  )
}
