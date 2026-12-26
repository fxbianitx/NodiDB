import { TriangleAlert } from 'lucide-react'
import { Button } from '@/app/components/ui'
import EmptyState from './EmptyState'
import { common } from '@/app/i18n'

interface Props {
  title?: string
  message?: string | null
  onRetry: () => void
  className?: string
}

/** Estado de error estándar: icono, mensaje y botón Reintentar. */
export default function ErrorState({ title = common.errorState.couldntLoad, message, onRetry, className }: Props) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title={title}
      description={message ?? undefined}
      className={className}
      action={<Button size="sm" onClick={onRetry}>{common.retry}</Button>}
    />
  )
}
