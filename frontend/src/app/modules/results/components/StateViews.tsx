import { Ban, Play } from 'lucide-react'
import { DbMessageCard, toDbMessage } from '@/app/modules/db-messages'
import type { QueryError } from '@/app/modules/query-editor'
import { EmptyState, GridSkeleton, LoadingOverlay } from '@/app/components/shared'
import { Button, Kbd } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { formatElapsed } from '../utils/elapsed'
import ResultNotices from './ResultNotices'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export function IdleView() {
  return (
    <EmptyState
      icon={Play}
      title={txt.stateViews.runAQueryToSee}
      action={<Kbd shortcut={SHORTCUTS.runQuery} />}
    />
  )
}

export function RunningView({ elapsedMs, onCancel }: { elapsedMs: number; onCancel: () => void }) {
  return (
    <div className="relative h-full">
      <GridSkeleton columns={5} rows={12} />
      <LoadingOverlay label={txt.stateViews.running(formatElapsed(elapsedMs))}>
        <Button size="sm" onClick={onCancel}>{common.cancel}</Button>
      </LoadingOverlay>
    </div>
  )
}

interface ErrorProps {
  error: QueryError
  onGoToError: () => void
}

/** Error de la consulta con la ficha estándar: explicación, texto del motor, datos y «Ir al error». */
export function ErrorView({ error, onGoToError }: ErrorProps) {
  const location = error.line !== undefined ? { line: error.line, column: error.position } : undefined
  const notices = error.notices ?? []
  return (
    <div className="flex h-full flex-col">
      {/* Avisos que el servidor envió antes de fallar (p. ej. RAISE NOTICE en una sentencia previa). */}
      {notices.length > 0 && <ResultNotices messages={notices} />}
      <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto p-6">
        <DbMessageCard
          message={error.db ?? toDbMessage(error)}
          location={location}
          actions={location && <Button size="sm" onClick={onGoToError}>{txt.stateViews.goToError}</Button>}
        />
      </div>
    </div>
  )
}

export function CancelledView() {
  return <EmptyState icon={Ban} title={txt.stateViews.queryCanceledByTheUser} />
}
