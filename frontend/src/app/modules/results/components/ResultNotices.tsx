import type { DbMessage } from '@/app/api'
import { DbMessageItem } from '@/app/modules/db-messages'

/** Advertencias y avisos del motor sobre el resultado (RAISE NOTICE, WARNING…), desplegables. */
export default function ResultNotices({ messages }: { messages: DbMessage[] }) {
  return (
    <div className="max-h-40 shrink-0 space-y-1 overflow-auto border-b border-border bg-sidebar/50 px-3 py-1.5 font-mono text-[length:var(--fs-ui-sm)]">
      {messages.map((m, i) => <DbMessageItem key={i} message={m} />)}
    </div>
  )
}
