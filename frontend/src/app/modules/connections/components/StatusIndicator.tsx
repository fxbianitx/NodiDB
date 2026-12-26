import { Loader2 } from 'lucide-react'
import { Tooltip } from '@/app/components/ui'
import type { ConnectionStatus } from '../types/connection.types'
import { txt } from '../i18n'

export default function StatusIndicator({ status, error }: { status: ConnectionStatus; error?: string }) {
  if (status === 'connecting') return <Loader2 size={12} className="animate-spin text-muted" aria-label={txt.statusIndicator.connecting} />
  if (status === 'connected') return <span title={txt.statusIndicator.connected} className="h-2 w-2 rounded-full bg-success" />
  if (status === 'error') {
    return (
      <Tooltip content={error ?? txt.statusIndicator.connectionError} side="right">
        <span className="h-2 w-2 rounded-full bg-error" />
      </Tooltip>
    )
  }
  return null
}
