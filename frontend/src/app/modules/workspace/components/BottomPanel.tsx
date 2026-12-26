import { Maximize2, Minimize2, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import type { BottomTab } from '@/app/context/layout/layout.types'
import { cn } from '@/app/utils/cn'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const TABS: { id: BottomTab; label: string }[] = [
  { id: 'results', get label() { return common.results } },
  { id: 'messages', get label() { return txt.bottomPanel.messages } },
]

interface BottomPanelProps {
  tab: BottomTab
  maximized: boolean
  onTabChange: (tab: BottomTab) => void
  onToggleMaximize: () => void
  onClose: () => void
  children: ReactNode
}

export default function BottomPanel({ tab, maximized, onTabChange, onToggleMaximize, onClose, children }: BottomPanelProps) {
  const MaxIcon = maximized ? Minimize2 : Maximize2
  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-border bg-bg">
      <header className="flex h-8 shrink-0 items-center justify-between border-b border-border bg-sidebar pl-1 pr-1.5">
        <div role="tablist" className="flex h-full">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => onTabChange(t.id)}
              className={cn(
                'section-label relative h-full cursor-pointer px-3 outline-none transition-colors hover:text-text',
                'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent',
                t.id === tab && 'text-text after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-accent',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          <IconButton label={maximized ? txt.bottomPanel.restorePanel : txt.bottomPanel.maximizePanel} size="sm" onClick={onToggleMaximize}>
            <MaxIcon size={13} />
          </IconButton>
          <IconButton label={txt.bottomPanel.closePanel} shortcut={SHORTCUTS.toggleBottomPanel} size="sm" onClick={onClose}>
            <X size={14} />
          </IconButton>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  )
}
