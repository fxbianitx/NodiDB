import type { KeyboardEvent } from 'react'
import type { MenuEntry } from '@/app/components/ui'
import { useVirtualList } from '@/app/hooks/useVirtualList'
import { useRowHeight } from '@/app/modules/settings'
import { ROW_HEIGHT, VIRTUALIZE_THRESHOLD } from '../constants/explorer.constants'
import type { ExplorerNode } from '../types/explorer.types'
import type { TreeRow as Row } from '../types/tree.types'
import ErrorRow from './ErrorRow'
import TreeRow from './TreeRow'
import { txt } from '../i18n'

interface Props {
  rows: Row[]
  selectedId: string | null
  menuFor: (node: ExplorerNode) => MenuEntry[]
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onOpen: (node: ExplorerNode) => void
  onDiagram: (node: ExplorerNode) => void
  onRetry: (id: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
}

export default function TreeView({ rows, selectedId, menuFor, onSelect, onToggle, onOpen, onDiagram, onRetry, onKeyDown }: Props) {
  const rowHeight = useRowHeight(ROW_HEIGHT)
  const activeIndex = rows.findIndex((r) => r.kind === 'node' && r.node.id === selectedId)
  const v = useVirtualList({ count: rows.length, rowHeight, threshold: VIRTUALIZE_THRESHOLD, activeIndex })

  return (
    <div
      ref={v.ref}
      role="tree"
      aria-label={txt.treeView.databaseExplorer}
      tabIndex={0}
      onScroll={v.onScroll}
      onKeyDown={onKeyDown}
      className="h-full overflow-auto outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent"
    >
      <div style={{ paddingTop: v.padTop, paddingBottom: v.padBottom }}>
        {rows.slice(v.start, v.end).map((row) =>
          row.kind === 'error' ? (
            <ErrorRow key={`err:${row.parentId}`} depth={row.depth} message={row.message} onRetry={() => onRetry(row.parentId)} rowHeight={rowHeight} />
          ) : (
            <TreeRow
              key={row.node.id}
              row={row}
              selected={row.node.id === selectedId}
              menu={menuFor(row.node)}
              onSelect={() => onSelect(row.node.id)}
              onToggle={() => onToggle(row.node.id)}
              onOpen={() => onOpen(row.node)}
              onDiagram={row.node.type === 'schema' ? () => onDiagram(row.node) : undefined}
              rowHeight={rowHeight}
            />
          ),
        )}
      </div>
    </div>
  )
}
