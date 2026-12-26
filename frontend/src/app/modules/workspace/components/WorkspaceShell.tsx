import { AppShell } from '@/app/components/shared'
import { useLocale } from '@/app/i18n'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { useEffect, useMemo } from 'react'
import { CommandPalette } from '@/app/modules/command-palette'
import { openHistoryEntry, openSavedQuery } from '../utils/workspaceActions'
import { openTableTab } from '../utils/openTableTab'
import { pruneQueryTabs } from '@/app/modules/query-editor'
import { useWorkspaceStore } from '../state/workspaceStore'
import CloseTabConfirm from './CloseTabConfirm'
import WindowCloseGuard from './WindowCloseGuard'
import EditorArea from './EditorArea'
import WorkspaceActivityBar from './WorkspaceActivityBar'
import WorkspaceSidePanel from './WorkspaceSidePanel'
import WorkspaceStatusBar from './WorkspaceStatusBar'
import WorkspaceTitleBar from './WorkspaceTitleBar'

export default function WorkspaceShell() {
  const visible = useLayoutStore((s) => s.sidebarVisible)
  const width = useLayoutStore((s) => s.sidebarWidth)
  const setWidth = useLayoutStore((s) => s.setSidebarWidth)

  const tabs = useWorkspaceStore((s) => s.tabs)
  // Limpia el estado de consultas de pestañas que ya no existen.
  useEffect(() => pruneQueryTabs(tabs.map((t) => t.id)), [tabs])

  // Elementos creados una sola vez: al arrastrar la barra lateral (cambia `width`) React reutiliza estos y no
  // vuelve a dibujar el editor, la rejilla ni el árbol en cada fotograma.
  // Con otro idioma se crean de nuevo para que se vuelvan a dibujar (conservan su estado).
  const locale = useLocale()
  const parts = useMemo(
    () => ({
      titleBar: <WorkspaceTitleBar />,
      activityBar: <WorkspaceActivityBar />,
      sidePanel: <WorkspaceSidePanel />,
      editor: <EditorArea />,
      statusBar: <WorkspaceStatusBar />,
    }),
    [locale], // eslint-disable-line react-hooks/exhaustive-deps
  )

  return (
    <>
      <AppShell
        {...parts}
        sidebar={{ visible, width, onResize: setWidth }}
      />
      <CloseTabConfirm />
      <WindowCloseGuard />
      <CommandPalette onOpenTable={(t) => openTableTab(t, 'data')} onOpenSavedQuery={openSavedQuery} onOpenHistory={openHistoryEntry} />
    </>
  )
}
