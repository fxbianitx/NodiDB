import { Button } from '@/app/components/ui'
import type { DbMessage } from '@/app/api'
import DbMessageCard from './DbMessageCard'
import { common } from '@/app/i18n'

interface Props {
  error: DbMessage
  onRetry?: () => void
}

/** Estado de error de una vista (tabla, estructura, diagrama…): la ficha estándar centrada y Reintentar. */
export default function DbErrorState({ error, onRetry }: Props) {
  return (
    <div className="flex h-full items-center justify-center overflow-auto p-6">
      <DbMessageCard message={error} actions={onRetry && <Button size="sm" onClick={onRetry}>{common.retry}</Button>} />
    </div>
  )
}
