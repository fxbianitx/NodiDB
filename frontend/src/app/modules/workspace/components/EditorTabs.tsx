import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import type { MenuEntry } from '@/app/components/ui'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { useWorkspaceTabs } from '../hooks/useWorkspaceTabs'
import type { Tab } from '../types/tab.types'
import TabBar from './TabBar'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Conecta la barra de pestañas con el store del workspace. */
export default function EditorTabs() {
  const ws = useWorkspaceTabs()
  const active = useActiveConnectionStore((s) => s.active)

  // Hasta la fase 2 solo conocemos el color de la conexión activa.
  const colorFor = (tab: Tab) => (tab.connectionId && tab.connectionId === active?.id ? active.color : undefined)

  const menuFor = (tab: Tab): MenuEntry[] => [
    { id: 'close', label: common.close, shortcut: SHORTCUTS.closeTab, onSelect: () => ws.requestClose(tab.id) },
    { id: 'others', label: txt.editorTabs.closeOthers, onSelect: () => ws.closeOthers(tab.id) },
    { id: 'right', label: txt.editorTabs.closeToTheRight, onSelect: () => ws.closeToRight(tab.id) },
    { id: 'all', label: txt.editorTabs.closeAll, onSelect: ws.closeAll },
    { id: 'sep', label: '', separator: true },
    { id: 'pin', label: tab.isPinned ? txt.editorTabs.unpin : txt.editorTabs.pin, onSelect: () => ws.togglePin(tab.id) },
  ]

  return (
    <TabBar
      tabs={ws.tabs}
      activeTabId={ws.activeTabId}
      colorFor={colorFor}
      menuFor={menuFor}
      onActivate={ws.activateTab}
      onClose={ws.requestClose}
      onReorder={ws.reorderTabs}
      onNewQuery={() => ws.newQuery()}
    />
  )
}
