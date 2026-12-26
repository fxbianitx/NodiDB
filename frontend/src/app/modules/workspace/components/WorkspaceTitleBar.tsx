import { PanelBottom, PanelLeft } from 'lucide-react'
import { TitleBar } from '@/app/components/shared'
import { IconButton } from '@/app/components/ui'
import { useShallow } from 'zustand/react/shallow'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { emitOpenCommandPalette } from '@/app/utils/appEvents'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { ConnectionSwitcher, EnvironmentBadge } from '@/app/modules/connections'
import { ThemeMenu } from '@/app/modules/settings'
import { useWorkspaceTabs } from '../hooks/useWorkspaceTabs'
import { usesBottomPanel } from '../utils/tabUtils'
import { txt } from '../i18n'

export default function WorkspaceTitleBar() {
  const { sidebarVisible, bottomPanelVisible, toggleSidebar, toggleBottomPanel } = useLayoutStore(
    useShallow((s) => ({ sidebarVisible: s.sidebarVisible, bottomPanelVisible: s.bottomPanelVisible, toggleSidebar: s.toggleSidebar, toggleBottomPanel: s.toggleBottomPanel })),
  )
  const { activeTab } = useWorkspaceTabs()
  const active = useActiveConnectionStore((s) => s.active)

  return (
    <TitleBar
      left={
        <div className="flex min-w-0 items-center gap-2">
          <ConnectionSwitcher />
          {active && <EnvironmentBadge connection={active} />}
        </div>
      }
      onSearchClick={emitOpenCommandPalette}
      actions={
        <>
          <IconButton label={txt.workspaceTitleBar.showOrHideSidebar} aria-pressed={sidebarVisible} onClick={toggleSidebar} className={sidebarVisible ? 'text-text' : undefined} shortcut={SHORTCUTS.toggleSidebar} tooltip={txt.workspaceTitleBar.sidebar}>
            <PanelLeft size={15} />
          </IconButton>
          {usesBottomPanel(activeTab) && (
          <IconButton label={txt.workspaceTitleBar.showOrHideBottomPanel} aria-pressed={bottomPanelVisible} onClick={toggleBottomPanel} className={bottomPanelVisible ? 'text-text' : undefined} shortcut={SHORTCUTS.toggleBottomPanel} tooltip={txt.workspaceTitleBar.bottomPanel}>
            <PanelBottom size={15} />
          </IconButton>
          )}
          <ThemeMenu />
        </>
      }
    />
  )
}
