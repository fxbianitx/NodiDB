import { MessageSquare } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import { Button } from '@/app/components/ui'
import { DbMessageItem } from '@/app/modules/db-messages'
import { cn } from '@/app/utils/cn'
import type { LogLine } from '../utils/buildLog'
import { txt } from '../i18n'

interface Props {
  lines: LogLine[]
  onClear: () => void
}

const TONE = { ok: 'text-success', error: 'text-error', muted: 'text-muted' } as const

export default function MessagesLog({ lines, onClear }: Props) {
  if (lines.length === 0)
    return <EmptyState icon={MessageSquare} title={txt.messagesLog.noMessages} description={txt.messagesLog.theRunLogWillAppear} />
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-7 shrink-0 items-center justify-end border-b border-border px-2">
        <Button size="sm" variant="ghost" onClick={onClear}>{txt.messagesLog.clear}</Button>
      </div>
      <ul className="min-h-0 flex-1 overflow-auto p-2 font-mono text-[length:var(--fs-ui-sm)] leading-5">
        {lines.map((l) => (
          <li key={l.id} className="flex items-start gap-3 py-px">
            <span className="shrink-0 text-faint">{l.time}</span>
            <span className="max-w-[28ch] shrink-0 truncate text-muted">{l.statement}</span>
            {l.message
              ? <div className="min-w-0 flex-1"><DbMessageItem message={l.message} location={l.location} /></div>
              : <span className={cn('min-w-0', TONE[l.tone])}>{l.text}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
