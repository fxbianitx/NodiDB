import { Bookmark, FolderTree, History, Settings } from 'lucide-react'
import type { ActivityItem } from '@/app/components/shared'
import type { ViewId } from '@/app/context/layout/layout.types'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export const SETTINGS_ITEM_ID = 'settings'

export const VIEW_ITEMS: (ActivityItem & { id: ViewId; title: string; hint: string })[] = [
  { id: 'explorer', get label() { return txt.views.explorer }, get title() { return txt.views.explorer }, icon: FolderTree, shortcut: SHORTCUTS.viewExplorer, get hint() { return txt.views.schemasAndTablesWillBe } },
  { id: 'history', get label() { return txt.views.history }, get title() { return txt.views.history }, icon: History, shortcut: SHORTCUTS.viewHistory, get hint() { return txt.views.yourQueryHistoryWillAppear } },
  { id: 'saved', get label() { return txt.views.saved }, get title() { return txt.views.saved }, icon: Bookmark, shortcut: SHORTCUTS.viewSaved, get hint() { return txt.views.yourSavedQueriesAndDiagrams } },
]

export const SETTINGS_ITEM: ActivityItem = {
  id: SETTINGS_ITEM_ID,
  get label() { return common.settings },
  icon: Settings,
  shortcut: SHORTCUTS.settings,
}

export const WELCOME_SHORTCUTS = [
  { get label() { return common.newQuery }, shortcut: SHORTCUTS.newQuery },
  { get label() { return common.commandPalette }, shortcut: SHORTCUTS.commandPalette },
  { get label() { return txt.views.switchConnection }, shortcut: SHORTCUTS.switchConnection },
  { get label() { return common.newWindow }, shortcut: SHORTCUTS.newWindow },
  { get label() { return txt.views.sidebar }, shortcut: SHORTCUTS.toggleSidebar },
  { get label() { return common.settings }, shortcut: SHORTCUTS.settings },
]
