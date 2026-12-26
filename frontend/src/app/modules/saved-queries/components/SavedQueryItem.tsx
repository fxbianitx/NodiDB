import { Bookmark } from 'lucide-react'
import { useState } from 'react'
import { ConnectionDot } from '@/app/components/shared'
import { ContextMenu, Input, type MenuEntry } from '@/app/components/ui'
import type { ConnectionColor } from '@/app/context/connection/connection.types'
import { cn } from '@/app/utils/cn'
import type { SavedQuery } from '../types/saved-query.types'
import { common } from '@/app/i18n'

interface Props {
  query: SavedQuery
  connection?: { name: string; color: ConnectionColor }
  renaming: boolean
  menu: MenuEntry[]
  onOpen: () => void
  onStartRename: () => void
  onRename: (name: string) => void
  onCancelRename: () => void
}

function RenameInput({ initial, onCommit, onCancel }: { initial: string; onCommit: (n: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial)
  return (
    <Input
      autoFocus
      size="sm"
      aria-label={common.newName}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => onCommit(name)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') onCommit(name)
        if (e.key === 'Escape') onCancel()
      }}
    />
  )
}

export default function SavedQueryItem({ query: q, connection, renaming, menu, onOpen, onStartRename, onRename, onCancelRename }: Props) {
  return (
    <ContextMenu items={menu}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (renaming) return
          if (e.key === 'F2') onStartRename()
          if (e.key === 'Enter') onOpen()
        }}
        className={cn('mx-1 flex cursor-default items-start gap-2 rounded px-2 py-1.5 outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent')}
      >
        <Bookmark size={13} className="mt-0.5 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <RenameInput initial={q.name} onCommit={onRename} onCancel={onCancelRename} />
          ) : (
            <>
              <p className="truncate text-[length:var(--fs-ui)] leading-4">{q.name}</p>
              {q.description && <p className="truncate text-[11px] text-muted">{q.description}</p>}
              {connection && (
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-faint">
                  <ConnectionDot color={connection.color} />
                  <span className="truncate">{connection.name}</span>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </ContextMenu>
  )
}
