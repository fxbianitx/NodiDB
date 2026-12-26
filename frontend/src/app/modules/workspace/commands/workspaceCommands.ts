import { Bookmark, FilePlus2, Undo2, FolderTree, History, Network, PanelBottom, PanelLeft, Settings, X } from 'lucide-react'
import { registerCommands } from '@/app/commands/commandRegistry'
import { getConnectionById, getEngine } from '@/app/modules/connections'
import { explorerSelection } from '@/app/modules/explorer'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { useWorkspaceStore } from '../state/workspaceStore'
import { openErTab } from '../utils/openTableTab'
import { usesBottomPanel } from '../utils/tabUtils'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const layout = () => useLayoutStore.getState()
const tabs = () => useWorkspaceStore.getState()
const active = () => useActiveConnectionStore.getState().active

/** El esquema que se ve en el explorador; si aún no se ha abierto, el de por defecto del motor (dbo, main, public…). */
function openActiveSchemaDiagram(): void {
  const c = active()
  if (!c) return
  const conn = getConnectionById(c.id)
  const shown = explorerSelection(c.id)
  const database = shown.database ?? c.database
  const schema = shown.schema ?? getEngine(c.engine).defaultSchema({ database, user: conn?.user ?? '' })
  openErTab({ connectionId: c.id, database, schema })
}

registerCommands([
  { id: 'new-query', get title() { return common.newQuery }, category: 'query', icon: FilePlus2, shortcut: SHORTCUTS.newQuery, run: () => tabs().newQuery() },
  { id: 'close-tab', get title() { return txt.workspaceCommands.closeTab }, category: 'navigation', icon: X, shortcut: SHORTCUTS.closeTab, when: () => tabs().activeTabId !== null, run: () => { const id = tabs().activeTabId; if (id) tabs().requestClose(id) } },
  { id: 'reopen-tab', get title() { return txt.workspaceCommands.reopenClosedTab }, category: 'navigation', icon: Undo2, shortcut: SHORTCUTS.reopenTab, when: () => tabs().closedStack.length > 0, run: () => tabs().reopenClosed() },
  { id: 'next-tab', get title() { return txt.workspaceCommands.nextTab }, category: 'navigation', shortcut: SHORTCUTS.nextTab, run: () => tabs().activateAdjacent(1) },
  { id: 'prev-tab', get title() { return txt.workspaceCommands.previousTab }, category: 'navigation', shortcut: SHORTCUTS.prevTab, run: () => tabs().activateAdjacent(-1) },
  { id: 'toggle-sidebar', get title() { return txt.workspaceCommands.toggleSidebar }, category: 'view', icon: PanelLeft, shortcut: SHORTCUTS.toggleSidebar, run: () => layout().toggleSidebar() },
  { id: 'toggle-bottom-panel', get title() { return txt.workspaceCommands.toggleBottomPanel }, category: 'view', icon: PanelBottom, shortcut: SHORTCUTS.toggleBottomPanel, when: () => usesBottomPanel(tabs().tabs.find((t) => t.id === tabs().activeTabId)), run: () => layout().toggleBottomPanel() },
  { id: 'view-explorer', get title() { return txt.workspaceCommands.showExplorer }, category: 'view', icon: FolderTree, shortcut: SHORTCUTS.viewExplorer, run: () => layout().selectView('explorer') },
  { id: 'view-history', get title() { return txt.workspaceCommands.showHistory }, category: 'view', icon: History, shortcut: SHORTCUTS.viewHistory, run: () => layout().selectView('history') },
  { id: 'view-saved', get title() { return txt.workspaceCommands.showSavedQueries }, category: 'view', icon: Bookmark, shortcut: SHORTCUTS.viewSaved, run: () => layout().selectView('saved') },
  { id: 'open-er-diagram', get title() { return common.viewSchemaDiagram }, category: 'navigation', icon: Network, keywords: ['diagrama', 'relaciones', 'er', 'erd', 'diagram', 'relationships'], when: () => active() !== null, run: openActiveSchemaDiagram },
  { id: 'open-settings', get title() { return txt.workspaceCommands.openSettings }, category: 'settings', icon: Settings, shortcut: SHORTCUTS.settings, run: () => tabs().openTab({ kind: 'settings', title: common.settings }) },
])
