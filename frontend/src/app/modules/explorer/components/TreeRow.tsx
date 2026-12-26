import { ChevronRight, Loader2, Network } from 'lucide-react'
import type { ReactNode } from 'react'
import { ContextMenu, IconButton, Tooltip, type MenuEntry } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { formatCompact } from '@/app/utils/format'
import { BASE_PADDING_PX, INDENT_PX } from '../constants/explorer.constants'
import type { TreeRow as Row } from '../types/tree.types'
import ColumnBadges from './ColumnBadges'
import NodeIcon from './NodeIcon'
import TableTooltip from './TableTooltip'
import { common } from '@/app/i18n'
import { nodeLabel } from '../utils/nodeLabel'

interface Props {
  row: Extract<Row, { kind: 'node' }>
  selected: boolean
  menu: MenuEntry[]
  onSelect: () => void
  onToggle: () => void
  onOpen: () => void
  /** Solo en esquemas: botón para abrir el diagrama ER (visible al pasar el ratón). */
  onDiagram?: () => void
  rowHeight: number
}

export default function TreeRow({ row, selected, menu, onSelect, onToggle, onOpen, onDiagram, rowHeight }: Props) {
  const { node, depth, expanded, loading } = row
  const openable = node.type === 'table' || node.type === 'view'

  const label: ReactNode = <span className={cn('truncate', node.type === 'column' && 'font-mono text-[length:var(--fs-ui-sm)]')}>{nodeLabel(node)}</span>

  const line = (
    <div
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={node.hasChildren ? expanded : undefined}
      aria-selected={selected}
      data-node-id={node.id}
      style={{ paddingLeft: BASE_PADDING_PX + depth * INDENT_PX, height: rowHeight }}
      onClick={(e) => {
        onSelect()
        // Las carpetas se abren con un clic; el segundo de un doble clic no las vuelve a cerrar.
        if (!openable && node.hasChildren && e.detail < 2) onToggle()
      }}
      onDoubleClick={openable ? onOpen : undefined}
      className={cn(
        'group/row flex cursor-default select-none items-center gap-1.5 pr-2 text-[length:var(--fs-ui)]',
        selected ? 'bg-active' : 'hover:bg-hover',
      )}
    >
      <span
        className="flex h-4 w-4 shrink-0 items-center justify-center text-muted"
        onClick={(e) => {
          if (!node.hasChildren) return
          e.stopPropagation()
          onToggle()
        }}
      >
        {loading ? <Loader2 size={12} className="animate-spin" /> : node.hasChildren && <ChevronRight size={12} className={cn('transition-transform', expanded && 'rotate-90')} />}
      </span>
      <NodeIcon type={node.type} open={expanded} />
      {openable ? <Tooltip content={<TableTooltip name={node.label} meta={node.meta} />} side="right">{label}</Tooltip> : label}
      {node.type === 'column' && <ColumnBadges meta={node.meta} />}
      <span className="min-w-2 flex-1" />
      {openable && <span className="shrink-0 font-mono text-[11px] text-faint">{formatCompact(node.meta.estimatedRows ?? 0)}</span>}
      {node.type === 'column' && <span className="shrink-0 truncate font-mono text-[11px] text-muted">{node.meta.dataType}</span>}
      {onDiagram && (
        <IconButton
          size="sm"
          label={common.viewSchemaDiagram}
          tooltipSide="right"
          className="-my-1 opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100"
          onClick={(e) => {
            e.stopPropagation()
            onDiagram()
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <Network size={13} />
        </IconButton>
      )}
    </div>
  )

  return menu.length > 0 ? <ContextMenu items={menu}>{line}</ContextMenu> : line
}
