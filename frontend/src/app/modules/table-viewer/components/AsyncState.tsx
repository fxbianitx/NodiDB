import type { DbMessage } from '@/app/api'
import { ListSkeleton } from '@/app/components/shared'
import { DbErrorState, toDbMessage } from '@/app/modules/db-messages'

export const LoadingBlock = ({ rows = 6 }: { rows?: number }) => <ListSkeleton rows={rows} rowClassName="h-5" className="p-4" />

/** Error de una vista de tabla con la ficha estándar de mensajes de base de datos. */
export const ErrorBlock = ({ error, onRetry }: { error: DbMessage | null; onRetry: () => void }) => (
  <DbErrorState error={error ?? toDbMessage(null)} onRetry={onRetry} />
)
