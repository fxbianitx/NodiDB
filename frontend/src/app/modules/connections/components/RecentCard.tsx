import { Loader2 } from 'lucide-react'
import { formatRelativeTime } from '@/app/utils/format'
import type { Connection, ConnectionStatus } from '../types/connection.types'
import { connectionColorVar } from '@/app/utils/connection'
import EngineBadge from './EngineBadge'
import { connectionAddress } from '../utils/connectionMapper'
import { txt } from '../i18n'

interface Props {
  connection: Connection
  status: ConnectionStatus
  onConnect: () => void
}

export default function RecentCard({ connection: c, status, onConnect }: Props) {
  return (
    <button
      type="button"
      onClick={onConnect}
      disabled={status === 'connecting'}
      className="relative flex cursor-pointer flex-col gap-1.5 overflow-hidden rounded-md border border-border bg-panel p-3 pt-3.5 text-left outline-none transition-colors hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent"
    >
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: connectionColorVar(c.color) }} />
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-ui)] font-medium">{c.name}</span>
        {status === 'connecting' ? <Loader2 size={12} className="animate-spin text-muted" /> : <EngineBadge engine={c.engine} />}
      </span>
      <span className="truncate font-mono text-[11px] text-muted">{connectionAddress(c)}</span>
      <span className="text-[11px] text-faint">{c.lastUsedAt ? formatRelativeTime(c.lastUsedAt) : txt.recentCard.neverUsed}</span>
    </button>
  )
}
