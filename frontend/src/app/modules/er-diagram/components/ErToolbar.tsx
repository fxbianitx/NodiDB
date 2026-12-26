import { foldText } from '@/app/utils/searchText'
import { ArrowDown, ArrowRight, BookOpen, Columns3, Crosshair, KeyRound, LayoutGrid, Maximize, MoreHorizontal, RefreshCw, Table2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button, DropdownMenu, IconButton, SearchInput, type MenuEntry } from '@/app/components/ui'
import type { ErDepth, ErDisplayMode, ErViewOptions } from '../types/er.types'
import MenuPicker, { type PickerOption } from './MenuPicker'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  tableCount: number
  relationCount: number
  tableNames: string[]
  focusTable?: string
  view: ErViewOptions
  legendOpen: boolean
  onViewChange: (patch: Partial<ErViewOptions>) => void
  onSearch: (name: string) => void
  onShowAll: () => void
  onZoom: (dir: 'in' | 'out' | 'fit') => void
  onRelayout: () => void
  onReload: () => void
  onToggleLegend: () => void
  /** Guardar / Exportar. */
  fileActions?: ReactNode
}

const MODES: PickerOption<ErDisplayMode>[] = [
  { value: 'all', get label() { return txt.erToolbar.allColumns }, get short() { return common.columns }, icon: <Columns3 size={12} /> },
  { value: 'keys', get label() { return txt.erToolbar.keysOnlyPkAndFk }, get short() { return txt.erToolbar.keys }, icon: <KeyRound size={12} /> },
  { value: 'tables', get label() { return txt.erToolbar.tableNameOnly }, get short() { return txt.erToolbar.names }, icon: <Table2 size={12} /> },
]
const DEPTHS: PickerOption<'1' | '2' | '0'>[] = [
  { value: '1', get label() { return txt.erToolbar.directNeighbors }, get short() { return txt.erToolbar.direct } },
  { value: '2', get label() { return txt.erToolbar.upTo2Levels }, short: '2 niveles' },
  { value: '0', get label() { return txt.erToolbar.allConnected }, get short() { return txt.erToolbar.all } },
]

/**
 * Barra del diagrama, compacta para que quepa en ventanas estrechas:
 * buscar · columnas · (foco) ……… guardar/exportar · zoom · más opciones.
 */
export default function ErToolbar(p: Props) {
  const [query, setQuery] = useState('')
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    const q = foldText(query.trim())
    const match = p.tableNames.find((n) => foldText(n) === q) ?? p.tableNames.find((n) => foldText(n).includes(q))
    if (match) p.onSearch(match)
  }

  const vertical = p.view.direction === 'DOWN'
  const more: MenuEntry[] = [
    { id: 'h', label: txt.erToolbar.layOutLeftToRight, icon: <ArrowRight size={13} />, checked: !vertical, onSelect: () => p.onViewChange({ direction: 'RIGHT' }) },
    { id: 'v', label: txt.erToolbar.layOutTopToBottom, icon: <ArrowDown size={13} />, checked: vertical, onSelect: () => p.onViewChange({ direction: 'DOWN' }) },
    { id: 's1', label: '', separator: true },
    { id: 'relayout', label: txt.erToolbar.rearrangeDiscardsManualPositions, icon: <LayoutGrid size={13} />, onSelect: p.onRelayout },
    { id: 'legend', label: txt.erToolbar.legend, icon: <BookOpen size={13} />, checked: p.legendOpen, onSelect: p.onToggleLegend },
    { id: 'reload', label: txt.erToolbar.readTheSchemaAgain, icon: <RefreshCw size={13} />, onSelect: p.onReload },
    { id: 's2', label: '', separator: true },
    { id: 'count', label: txt.erToolbar.tablesRelationships(p.tableCount, p.relationCount), disabled: true },
  ]

  return (
    <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border px-2">
      <div className="w-44 min-w-24 shrink">
        <SearchInput placeholder={txt.erToolbar.searchTable} value={query} list="er-table-names" onValueChange={setQuery} onKeyDown={onKey} aria-label={txt.erToolbar.searchTableInTheDiagram} />
        <datalist id="er-table-names">{p.tableNames.map((n) => <option key={n} value={n} />)}</datalist>
      </div>
      <MenuPicker title={txt.erToolbar.whatToShowForEach} value={p.view.mode} options={MODES} onChange={(mode) => p.onViewChange({ mode })} />
      {p.focusTable && (
        // Foco: una "píldora" con la tabla, cuántas vecinas incluir y una X para volver al esquema completo.
        <span className="flex min-w-0 shrink items-center rounded bg-accent-soft pl-2 text-[length:var(--fs-ui-sm)] text-accent-text" title={txt.erToolbar.focusedOn(p.focusTable)}>
          <Crosshair size={12} className="mr-1 shrink-0" />
          <span className="min-w-12 max-w-36 truncate font-mono">{p.focusTable}</span>
          <MenuPicker title={txt.erToolbar.whichNeighboringTablesToInclude} value={String(p.view.depth) as '1' | '2' | '0'} options={DEPTHS} onChange={(v) => p.onViewChange({ depth: Number(v) as ErDepth })} />
          <IconButton size="sm" label={txt.erToolbar.clearFocusSeeTheFull} onClick={p.onShowAll}><X size={12} /></IconButton>
        </span>
      )}
      <span className="min-w-1 flex-1" />
      {p.fileActions}
      <div className="flex shrink-0 items-center gap-0.5 border-l border-border pl-1.5">
        <IconButton size="sm" label={txt.erToolbar.zoomOut} onClick={() => p.onZoom('out')}><ZoomOut size={14} /></IconButton>
        <IconButton size="sm" label={txt.erToolbar.zoomIn} onClick={() => p.onZoom('in')}><ZoomIn size={14} /></IconButton>
        <IconButton size="sm" label={txt.erToolbar.fitToView} onClick={() => p.onZoom('fit')}><Maximize size={14} /></IconButton>
        <DropdownMenu
          align="end"
          items={more}
          trigger={<Button size="sm" variant="ghost" className="w-6 px-0" aria-label={txt.erToolbar.moreDiagramOptions} title={txt.erToolbar.moreOptions}><MoreHorizontal size={14} /></Button>}
        />
      </div>
    </div>
  )
}
