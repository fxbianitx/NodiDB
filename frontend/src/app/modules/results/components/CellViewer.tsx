import { Copy, X } from 'lucide-react'
import { useState } from 'react'
import { IconButton, Tabs, type TabItem } from '@/app/components/ui'
import { VIEWER_WIDTH } from '../constants/grid.constants'
import type { GridColumn } from '../types/results.types'
import { VIEWER_MAX_CHARS, viewerText } from '../utils/viewerText'
import JsonTree from './JsonTree'
import { txt } from '../i18n'
import { formatNumber } from '@/app/utils/format'

interface Props {
  column: GridColumn
  value: unknown
  onCopy: () => void
  onClose: () => void
}

export default function CellViewer({ column, value, onCopy, onClose }: Props) {
  const [tab, setTab] = useState('text')
  const { text, length, truncated, json } = viewerText(value)

  const items: TabItem[] = [
    { id: 'text', label: txt.cellViewer.text, content: <pre className="h-full overflow-auto p-3 font-mono text-[length:var(--fs-ui-sm)] leading-5 whitespace-pre-wrap break-all">{text}{truncated && <span className="mt-2 block font-sans text-muted">{txt.cellViewer.showingFirst(formatNumber(VIEWER_MAX_CHARS))}</span>}</pre> },
    ...(json ? [{ id: 'json', label: 'JSON', content: <div className="h-full overflow-auto p-3 font-mono text-[length:var(--fs-ui-sm)] leading-5"><JsonTree value={json.parsed} /></div> }] : []),
  ]

  return (
    <aside className="flex shrink-0 flex-col border-l border-border bg-panel" style={{ width: VIEWER_WIDTH }} aria-label={txt.cellViewer.cellViewer}>
      <header className="flex h-8 shrink-0 items-center justify-between border-b border-border pl-3 pr-1">
        <div className="min-w-0">
          <span className="font-mono text-[length:var(--fs-ui-sm)] font-medium">{column.name}</span>
          <span className="ml-2 font-mono text-[10px] text-faint">{column.dataType}</span>
        </div>
        <div className="flex gap-0.5">
          <IconButton label={txt.cellViewer.copyValue} size="sm" onClick={onCopy}><Copy size={13} /></IconButton>
          <IconButton label={txt.cellViewer.closeViewer} tooltipSide="left" size="sm" onClick={onClose}><X size={14} /></IconButton>
        </div>
      </header>
      <Tabs className="min-h-0 flex-1" size="sm" value={json ? tab : 'text'} onValueChange={setTab} items={items} />
      <footer className="shrink-0 border-t border-border px-3 py-1 font-mono text-[11px] text-muted">
        {value === null || value === undefined ? 'NULL' : txt.cellViewer.characters(formatNumber(length))}
      </footer>
    </aside>
  )
}
