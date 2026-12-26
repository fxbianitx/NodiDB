import { matchesText } from '@/app/utils/searchText'
import { Crosshair, Eye, FileCode, Rows3, Table2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, IconButton, SearchInput } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import { formatCompact } from '@/app/utils/format'
import type { ErRelation, ErTable } from '../types/er.types'
import { ColumnRow, RelationCard } from './TableDetailParts'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  table: ErTable
  relations: ErRelation[]
  onClose: () => void
  onSelectTable: (tableId: string) => void
  onOpenData: () => void
  onOpenStructure: () => void
  onNewSelect: () => void
  onFocus: () => void
}

type Section = 'columns' | 'relations'

/** Panel lateral con el detalle de la tabla seleccionada en el diagrama. */
export default function TableDetailPanel(p: Props) {
  const { table } = p
  const [section, setSection] = useState<Section>('columns')
  const [query, setQuery] = useState('')
  const parents = p.relations.filter((r) => r.fromTable === table.id)
  const children = p.relations.filter((r) => r.toTable === table.id && r.fromTable !== table.id)
  const columns = table.columns.filter((c) => matchesText(c.name, query) || matchesText(c.dataType, query))
  const sections: { id: Section; label: string; count: number }[] = [
    { id: 'columns', label: common.columns, count: table.columns.length },
    { id: 'relations', label: common.relationships, count: parents.length + children.length },
  ]

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-sidebar" aria-label={txt.tableDetailPanel.detailsFor(table.name)}>
      <header className="flex shrink-0 items-start gap-2.5 p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
          {table.kind === 'table' ? <Table2 size={15} /> : <Eye size={15} />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-mono text-[13px] font-semibold text-text" title={table.id}>{table.name}</h2>
          <p className="truncate text-[11px] text-muted">{table.schema} · {table.kind === 'table' ? txt.tableDetailPanel.table : common.view} · {txt.tableDetailPanel.rows(formatCompact(table.estimatedRows))}</p>
        </div>
        <IconButton size="sm" label={txt.tableDetailPanel.closeDetails} onClick={p.onClose}><X size={13} /></IconButton>
      </header>


      <div className="flex shrink-0 items-center gap-1.5 px-3 pb-3">
        <Button size="sm" variant="primary" className="flex-1" onClick={p.onOpenData}><Table2 size={12} />{common.openData}</Button>
        <Button size="sm" className="flex-1" onClick={p.onOpenStructure}><Rows3 size={12} />{common.structure}</Button>
        <IconButton size="sm" variant="secondary" label={common.newSelectQuery} onClick={p.onNewSelect}><FileCode size={13} /></IconButton>
        <IconButton size="sm" variant="secondary" label={txt.tableDetailPanel.centerOnItsRelationships} onClick={p.onFocus}><Crosshair size={13} /></IconButton>
      </div>

      <div role="tablist" aria-label={txt.tableDetailPanel.tableDetails} className="mx-3 flex h-7 shrink-0 items-center rounded-md border border-border bg-bg p-0.5">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            onClick={() => setSection(s.id)}
            className={cn(
              'flex h-full flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[5px] text-[11.5px] transition-colors',
              section === s.id ? 'bg-active text-text' : 'text-muted hover:text-text',
            )}
          >
            {s.label}
            <span className="text-[10.5px] text-faint">{s.count}</span>
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-3 pb-3 pt-2.5">
        {section === 'columns' ? (
          <>
            {table.columns.length > 8 && (
              <SearchInput className="mb-2" placeholder={txt.tableDetailPanel.filterColumns} aria-label={txt.tableDetailPanel.filterColumns2} value={query} onValueChange={setQuery} />
            )}
            <ul className="-mx-1 space-y-px">{columns.map((c) => <ColumnRow key={c.name} column={c} />)}</ul>
            {columns.length === 0 && <p className="py-4 text-center text-[11px] text-faint">{txt.tableDetailPanel.noColumnsMatch}</p>}
          </>
        ) : (
          <div className="space-y-4">
            <RelationGroup title={txt.tableDetailPanel.references} hint={txt.tableDetailPanel.parents} tone="parent" empty={txt.tableDetailPanel.pointsToNone}>
              {parents.map((r) => <RelationCard key={r.id} relation={r} side="parent" onSelect={p.onSelectTable} />)}
            </RelationGroup>
            <RelationGroup title={txt.tableDetailPanel.referencedBy} hint={txt.tableDetailPanel.children} tone="child" empty={txt.tableDetailPanel.noneReferences}>
              {children.map((r) => <RelationCard key={r.id} relation={r} side="child" onSelect={p.onSelectTable} />)}
            </RelationGroup>
          </div>
        )}
      </div>
    </aside>
  )
}

interface GroupProps {
  title: string
  hint: string
  tone: 'parent' | 'child'
  empty: string
  children: ReactNode[]
}

function RelationGroup({ title, hint, tone, empty, children }: GroupProps) {
  return (
    <section>
      <h3 className="section-label mb-1.5 flex items-center gap-1.5 text-text">
        {title}
        <span className={cn('font-sans text-[11px] font-normal', tone === 'parent' ? 'text-er-parent' : 'text-er-child')}>{hint}</span>
        <span className="ml-auto font-sans text-[11px] font-normal text-faint">{children.length}</span>
      </h3>
      {children.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-2.5 py-2 text-[11px] text-faint">{empty}</p>
      ) : (
        <div className="space-y-1.5">{children}</div>
      )}
    </section>
  )
}
