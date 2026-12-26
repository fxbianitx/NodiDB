import { Kbd } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { PaletteItem } from '../types/palette.types'
import HighlightChars from './HighlightChars'

interface Props {
  item: PaletteItem
  selected: boolean
  onHover: () => void
  onRun: () => void
}

export default function PaletteRow({ item, selected, onHover, onRun }: Props) {
  const Icon = item.icon
  return (
    <div
      role="option"
      aria-selected={selected}
      data-selected={selected}
      onMouseMove={onHover}
      onClick={onRun}
      className={cn('mx-1 flex h-8 cursor-pointer items-center gap-2.5 rounded px-2', selected && 'bg-active')}
    >
      <Icon size={14} strokeWidth={1.6} className="shrink-0 text-muted" />
      <span className="min-w-0 truncate text-[length:var(--fs-ui)]">
        <HighlightChars text={item.title} indices={item.indices} />
      </span>
      {item.secondary && <span className="min-w-0 truncate text-[11px] text-muted">{item.secondary}</span>}
      <span className="flex-1" />
      {item.shortcut && <Kbd shortcut={item.shortcut} />}
    </div>
  )
}
