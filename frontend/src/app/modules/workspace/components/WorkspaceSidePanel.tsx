import { EmptyState, ErrorBoundary, SidePanel } from '@/app/components/shared'
import type { ReactNode } from 'react'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { ExplorerSidebar, ExplorerSidebarActions } from '@/app/modules/explorer'
import { HistorySidebar } from '@/app/modules/history'
import { VIEW_ITEMS } from '../constants/views'
import { useWorkspaceStore } from '../state/workspaceStore'
import { openErTab, openTableTab } from '../utils/openTableTab'
import { insertHistoryEntry, openHistoryEntry, saveHistoryAsQuery } from '../utils/workspaceActions'
import SavedPanel from './SavedPanel'

export default function WorkspaceSidePanel() {
  const activeView = useLayoutStore((s) => s.activeView)
  const newQuery = useWorkspaceStore((s) => s.newQuery)
  const view = VIEW_ITEMS.find((v) => v.id === activeView) ?? VIEW_ITEMS[0]

  let actions: ReactNode
  let content: ReactNode = <EmptyState icon={view.icon} title={view.label} description={view.hint} />

  if (view.id === 'explorer') {
    actions = <ExplorerSidebarActions />
    content = (
      <ExplorerSidebar
        onNewQuery={newQuery}
        onOpenTable={openTableTab}
        onOpenDiagram={openErTab}
      />
    )
  } else if (view.id === 'history') {
    content = <HistorySidebar onOpenInTab={openHistoryEntry} onInsertInCurrent={insertHistoryEntry} onSaveAsQuery={saveHistoryAsQuery} onNewQuery={() => newQuery()} />
  } else if (view.id === 'saved') {
    content = <SavedPanel />
  }

  return (
    <SidePanel title={view.title} actions={actions}>
      <ErrorBoundary key={view.id} title={view.title}>
        {content}
      </ErrorBoundary>
    </SidePanel>
  )
}
