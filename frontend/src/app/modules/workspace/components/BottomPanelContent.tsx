import { Table2 } from 'lucide-react'
import { EmptyState } from '@/app/components/shared'
import type { BottomTab } from '@/app/context/layout/layout.types'
import { Button } from '@/app/components/ui'
import { QueryMessagesPanel, QueryResultsPanel } from '@/app/modules/results'
import { useWorkspaceStore } from '../state/workspaceStore'
import type { Tab } from '../types/tab.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Contenido del panel inferior según la pestaña activa. */
export default function BottomPanelContent({ tab, activeTab }: { tab: BottomTab; activeTab: Tab | null }) {
  const newQuery = useWorkspaceStore((s) => s.newQuery)
  if (activeTab?.kind !== 'query')
    return (
      <EmptyState icon={Table2} title={common.noResults} description={txt.bottomPanelContent.openAQueryTabTo} action={<Button size="sm" onClick={() => newQuery()}>{common.newQuery}</Button>} />
    )
  return tab === 'results' ? <QueryResultsPanel tabId={activeTab.id} /> : <QueryMessagesPanel tabId={activeTab.id} />
}
