import { ActivityBar } from '@/app/components/shared'
import type { ViewId } from '@/app/context/layout/layout.types'
import { useLayoutStore } from '@/app/context/layout/layoutStore'
import { useWorkspaceStore } from '../state/workspaceStore'
import { SETTINGS_ITEM, SETTINGS_ITEM_ID, VIEW_ITEMS } from '../constants/views'
import { common } from '@/app/i18n'

export default function WorkspaceActivityBar() {
  const activeView = useLayoutStore((s) => s.activeView)
  const sidebarVisible = useLayoutStore((s) => s.sidebarVisible)
  const selectView = useLayoutStore((s) => s.selectView)
  const openTab = useWorkspaceStore((s) => s.openTab)

  const onSelect = (id: string) =>
    id === SETTINGS_ITEM_ID ? openTab({ kind: 'settings', title: common.settings }) : selectView(id as ViewId)

  return (
    <ActivityBar
      items={VIEW_ITEMS}
      bottomItems={[SETTINGS_ITEM]}
      activeId={sidebarVisible ? activeView : null}
      onSelect={onSelect}
    />
  )
}
