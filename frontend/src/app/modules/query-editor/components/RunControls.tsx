import { ChevronDown, Loader2, Play, Square } from 'lucide-react'
import { Button, DropdownMenu, Kbd, type MenuEntry } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import type { RunMode } from '../types/query.types'
import { formatElapsed } from '../utils/format'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  running: boolean
  elapsedMs: number
  hasSelection: boolean
  /** El motor sabe explicar el plan; si no, la opción no se muestra. */
  canExplain: boolean
  onRunDefault: () => void
  onRun: (mode: RunMode) => void
  onCancel: () => void
}

export default function RunControls({ running, elapsedMs, hasSelection, canExplain, onRunDefault, onRun, onCancel }: Props) {
  if (running) {
    return (
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={onCancel}>
          <Square size={11} fill="currentColor" />
          {common.cancel}
        </Button>
        <span className="flex items-center gap-1.5 font-mono text-[length:var(--fs-ui-sm)] text-muted">
          <Loader2 size={12} className="animate-spin" />
          {txt.runControls.runningFor(formatElapsed(elapsedMs))}
        </span>
      </div>
    )
  }

  const items: MenuEntry[] = [
    { id: 'all', label: txt.runControls.runAll, onSelect: () => onRun('all') },
    { id: 'selection', label: txt.runControls.runSelection, disabled: !hasSelection, onSelect: () => onRun('selection') },
    { id: 'current', label: txt.runControls.runCurrentStatement, shortcut: SHORTCUTS.runCurrent, onSelect: () => onRun('current') },
    ...(canExplain
      ? [{ id: 'sep', label: '', separator: true }, { id: 'explain', label: txt.runControls.explainPlan, onSelect: () => onRun('explain') }]
      : []),
  ]

  return (
    <div className="flex items-center">
      <Button size="sm" variant="primary" className="rounded-r-none" onClick={onRunDefault}>
        <Play size={11} fill="currentColor" />
        {txt.runControls.run}
        <Kbd shortcut={SHORTCUTS.runQuery} className="opacity-80 [&_kbd]:border-accent-fg/30 [&_kbd]:bg-accent-fg/15 [&_kbd]:text-accent-fg" />
      </Button>
      <DropdownMenu
        align="end"
        items={items}
        trigger={
          <Button size="sm" variant="primary" aria-label={txt.runControls.moreRunOptions} className="rounded-l-none border-l border-accent-fg/25 px-1.5">
            <ChevronDown size={13} />
          </Button>
        }
      />
    </div>
  )
}
