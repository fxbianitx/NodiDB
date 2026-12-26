import { ArrowRight } from 'lucide-react'
import type { RelationInfo } from '@/app/modules/explorer'

const short = (qualified: string) => qualified.replace(/^public\./, '')

export default function RelationCard({ relation: r, onOpen }: { relation: RelationInfo; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md border border-border bg-panel px-3 py-2 text-left outline-none transition-colors hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent"
    >
      <span className="flex items-center gap-2 font-mono text-[length:var(--fs-ui-sm)]">
        <span>{short(r.fromTable)}.<span className="font-medium">{r.fromColumn}</span></span>
        <ArrowRight size={12} className="shrink-0 text-muted" />
        <span>{short(r.toTable)}.<span className="font-medium">{r.toColumn}</span></span>
      </span>
      <span className="font-mono text-[11px] text-faint">{r.constraintName}</span>
    </button>
  )
}
