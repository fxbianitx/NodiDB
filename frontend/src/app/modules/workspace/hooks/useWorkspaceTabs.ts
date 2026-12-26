import { useShallow } from 'zustand/react/shallow'
import { useWorkspaceStore } from '../state/workspaceStore'

/** Expone el store de pestañas a los componentes. */
export function useWorkspaceTabs() {
  const tabs = useWorkspaceStore((s) => s.tabs)
  const activeTabId = useWorkspaceStore((s) => s.activeTabId)
  const actions = useWorkspaceStore(
    useShallow((s) => ({
    openTab: s.openTab,
    newQuery: s.newQuery,
    closeTab: s.closeTab,
    requestClose: s.requestClose,
    activateTab: s.activateTab,
    closeOthers: s.closeOthers,
    closeToRight: s.closeToRight,
    closeAll: s.closeAll,
    reorderTabs: s.reorderTabs,
    togglePin: s.togglePin,
    markDirty: s.markDirty,
    renameTab: s.renameTab,
  })),
  )
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null
  return { tabs, activeTabId, activeTab, ...actions }
}
