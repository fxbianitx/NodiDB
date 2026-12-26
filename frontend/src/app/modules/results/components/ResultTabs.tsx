import { Tooltip } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { txt } from '../i18n'

interface Props {
  statements: string[]
  active: number
  onChange: (i: number) => void
}

export default function ResultTabs({ statements, active, onChange }: Props) {
  return (
    <div role="tablist" className="flex h-7 shrink-0 border-b border-border bg-sidebar">
      {statements.map((s, i) => (
        <Tooltip key={i} content={<span className="block max-w-80 truncate font-mono">{s.replace(/\s+/g, ' ').slice(0, 80)}</span>}>
          <button
            role="tab"
            aria-selected={i === active}
            onClick={() => onChange(i)}
            className={cn(
              'relative cursor-pointer px-3 text-[length:var(--fs-ui-sm)] outline-none transition-colors hover:text-text focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
              i === active ? 'text-text after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent' : 'text-muted',
            )}
          >
            {txt.resultTabs.result} {i + 1}
          </button>
        </Tooltip>
      ))}
    </div>
  )
}
