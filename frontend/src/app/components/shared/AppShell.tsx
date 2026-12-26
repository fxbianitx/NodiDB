import type { ReactNode } from 'react'
import {
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from '@/app/context/layout/layout.constants'
import { ResizablePanel } from './ResizablePanels'

interface AppShellProps {
  titleBar: ReactNode
  activityBar: ReactNode
  sidePanel: ReactNode
  editor: ReactNode
  statusBar: ReactNode
  sidebar: { visible: boolean; width: number; onResize: (width: number) => void }
}

/** Marco de la ventana: TitleBar / (ActivityBar + SidePanel + Editor) / StatusBar. */
export default function AppShell({ titleBar, activityBar, sidePanel, editor, statusBar, sidebar }: AppShellProps) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-text">
      {titleBar}
      <div className="flex min-h-0 flex-1">
        {activityBar}
        {sidebar.visible && (
          <ResizablePanel
            axis="horizontal"
            edge="end"
            size={sidebar.width}
            min={SIDEBAR_MIN_WIDTH}
            max={SIDEBAR_MAX_WIDTH}
            onResize={sidebar.onResize}
            className="border-r border-border bg-sidebar"
          >
            {sidePanel}
          </ResizablePanel>
        )}
        <main className="flex min-w-0 flex-1 flex-col bg-bg">{editor}</main>
      </div>
      {statusBar}
    </div>
  )
}
