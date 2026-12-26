import { ErrorBoundary, ResizablePanel } from '@/app/components/shared'
import { BOTTOM_DEFAULT_RATIO, BOTTOM_MAX_RATIO, BOTTOM_MIN_HEIGHT } from '@/app/context/layout/layout.constants'
import { useShallow } from 'zustand/react/shallow'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { useWorkspaceTabs } from '../hooks/useWorkspaceTabs'
import { usesBottomPanel } from '../utils/tabUtils'
import BottomPanel from './BottomPanel'
import EditorTabs from './EditorTabs'
import EmptyWorkspace from './EmptyWorkspace'
import BottomPanelContent from './BottomPanelContent'
import TabContent from './TabContent'
import { txt } from '../i18n'

export default function EditorArea() {
  const { activeTab, closeTab } = useWorkspaceTabs()
  // Solo lo del panel inferior: arrastrar la barra lateral no vuelve a dibujar el editor ni la rejilla.
  const layout = useLayoutStore(
    useShallow((s) => ({
      bottomPanelVisible: s.bottomPanelVisible,
      bottomPanelMaximized: s.bottomPanelMaximized,
      bottomPanelHeight: s.bottomPanelHeight,
      bottomPanelTab: s.bottomPanelTab,
      setBottomPanelHeight: s.setBottomPanelHeight,
      setBottomPanelTab: s.setBottomPanelTab,
      toggleBottomMaximized: s.toggleBottomMaximized,
      toggleBottomPanel: s.toggleBottomPanel,
    })),
  )
  const showPanel = layout.bottomPanelVisible && usesBottomPanel(activeTab)
  const maximized = showPanel && layout.bottomPanelMaximized

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorTabs />
      <div className="min-h-0 flex-1 overflow-hidden" hidden={maximized}>
        {/* Un error en una pestaña solo afecta a esa pestaña (key: al cambiar de pestaña empieza limpia). */}
        {activeTab ? (
          <ErrorBoundary key={activeTab.id} title={txt.editorArea.thisTab} extra={{ label: txt.editorArea.closeTab, onClick: () => closeTab(activeTab.id) }}>
            <TabContent tab={activeTab} />
          </ErrorBoundary>
        ) : (
          <EmptyWorkspace />
        )}
      </div>
      {showPanel && (
        <ResizablePanel
          axis="vertical"
          edge="start"
          size={layout.bottomPanelHeight}
          defaultRatio={BOTTOM_DEFAULT_RATIO}
          min={BOTTOM_MIN_HEIGHT}
          maxRatio={BOTTOM_MAX_RATIO}
          onResize={layout.setBottomPanelHeight}
          fill={maximized}
          className="flex-col"
        >
          <BottomPanel
            tab={layout.bottomPanelTab}
            maximized={maximized}
            onTabChange={layout.setBottomPanelTab}
            onToggleMaximize={layout.toggleBottomMaximized}
            onClose={layout.toggleBottomPanel}
          >
            <ErrorBoundary key={activeTab?.id} title={txt.editorArea.theResultsPanel}>
              <BottomPanelContent tab={layout.bottomPanelTab} activeTab={activeTab} />
            </ErrorBoundary>
          </BottomPanel>
        </ResizablePanel>
      )}
    </div>
  )
}
