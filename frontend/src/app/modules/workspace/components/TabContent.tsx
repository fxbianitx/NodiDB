import { FileCode, Loader2, Network, Settings, Table2, type LucideIcon } from 'lucide-react'
import { memo, Suspense } from 'react'
import { EmptyState } from '@/app/components/shared'
import { ErDiagramPage } from '@/app/modules/er-diagram'
import { QueryEditorPage } from '@/app/modules/query-editor'
import { SettingsPage, type SettingsSection } from '@/app/modules/settings'
import { TableViewerPage, type InitialFilter } from '@/app/modules/table-viewer'
import { convertToSavedDiagram, openErTab, openSettingsTab, openTableTab } from '../utils/openTableTab'
import { useWorkspaceStore } from '../state/workspaceStore'
import type { Tab, TabKind } from '../types/tab.types'
import { common, useLocale } from '@/app/i18n'
import { txt } from '../i18n'

const META: Record<TabKind, { icon: LucideIcon; title: string; hint: string }> = {
  query: { icon: FileCode, get title() { return txt.tabContent.queryEditor }, get hint() { return txt.tabContent.theSqlEditorIsComing } },
  table: { icon: Table2, get title() { return txt.tabContent.tableViewer }, hint: '' },
  settings: { icon: Settings, get title() { return common.settings }, hint: '' },
  welcome: { icon: FileCode, get title() { return txt.tabContent.welcome }, hint: '' },
  er: { icon: Network, get title() { return txt.tabContent.erDiagram }, hint: '' },
}

/** Marcador de posición del contenido de una pestaña. */
const SECTIONS: SettingsSection[] = ['appearance', 'diagram', 'editor', 'queries', 'shortcuts', 'about']
const isSection = (v: unknown): v is SettingsSection => SECTIONS.includes(v as SettingsSection)

const isInitialFilter = (v: unknown): v is InitialFilter => {
  if (typeof v !== 'object' || v === null) return false
  const f = v as { column?: unknown; filters?: unknown; rawWhere?: unknown; at?: unknown }
  return typeof f.at === 'number' && (typeof f.column === 'string' || Array.isArray(f.filters) || typeof f.rawWhere === 'string')
}

/** Mientras llega el código de la página (solo la primera vez que se abre una de su tipo). */
function PageLoading() {
  return (
    <div role="status" className="flex h-full items-center justify-center gap-2 text-[length:var(--fs-ui-sm)] text-muted">
      <Loader2 size={14} className="animate-spin" />{common.loading}
    </div>
  )
}

/** memo: redimensionar el panel inferior vuelve a dibujar EditorArea, pero no la pestaña (su `tab` no cambia). */
export default memo(function TabContent({ tab }: { tab: Tab }) {
  useLocale()
  return (
    <Suspense fallback={<PageLoading />}>
      <TabBody tab={tab} />
    </Suspense>
  )
})

function TabBody({ tab }: { tab: Tab }) {
  const markDirty = useWorkspaceStore((s) => s.markDirty)
  const newQuery = useWorkspaceStore((s) => s.newQuery)
  const renameTab = useWorkspaceStore((s) => s.renameTab)
  const retargetTab = useWorkspaceStore((s) => s.retargetTab)
  if (tab.kind === 'query') {
    return (
      <QueryEditorPage
        tabId={tab.id}
        connectionId={tab.connectionId}
        initialSql={typeof tab.payload?.sql === 'string' ? tab.payload.sql : undefined}
        savedQueryId={typeof tab.payload?.savedQueryId === 'string' ? tab.payload.savedQueryId : undefined}
        onDirtyChange={(dirty) => markDirty(tab.id, dirty)}
        onRenameTab={(title) => renameTab(tab.id, title)}
        onConnectionChange={(connectionId) => retargetTab(tab.id, connectionId)}
      />
    )
  }
  if (tab.kind === 'table') {
    const p = tab.payload ?? {}
    const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
    return (
      <TableViewerPage
        target={{ connectionId: str('connectionId'), database: str('database'), schema: str('schema'), table: str('table') }}
        initialView={str('view') || undefined}
        requestAt={typeof p.at === 'number' ? p.at : undefined}
        initialFilter={isInitialFilter(p.filter) ? p.filter : undefined}
        onOpenTable={(t, filter) => openTableTab(t, 'data', filter)}
        onOpenQuery={(connectionId, sql) => newQuery(connectionId, sql)}
        onChangeConnection={(connectionId, database) => retargetTab(tab.id, connectionId, database)}
        onOpenDiagram={(t) => openErTab({ ...t, focusTable: t.table })}
      />
    )
  }
  if (tab.kind === 'er') {
    const p = tab.payload ?? {}
    const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
    return (
      <ErDiagramPage
        target={{ connectionId: str('connectionId'), database: str('database'), schema: str('schema'), focusTable: str('focusTable') || undefined, diagramId: str('diagramId') || undefined }}
        onOpenTable={(t, view) => openTableTab(t, view)}
        onNewQuery={(connectionId, sql) => newQuery(connectionId, sql)}
        onOpenSettings={() => openSettingsTab('diagram')}
        onSaved={(d) => convertToSavedDiagram(tab.id, d)}
      />
    )
  }
  if (tab.kind === 'settings') {
    const p = tab.payload ?? {}
    return <SettingsPage section={isSection(p.section) ? p.section : undefined} at={typeof p.at === 'number' ? p.at : undefined} />
  }
  const m = META[tab.kind]
  return <EmptyState icon={m.icon} title={`${m.title} · ${tab.title}`} description={m.hint} />
}
