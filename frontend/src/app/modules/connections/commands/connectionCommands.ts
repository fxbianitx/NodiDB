import { AppWindow, ArrowLeftRight, PlugZap } from 'lucide-react'
import { registerCommands } from '@/app/commands/commandRegistry'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { openAppWindow } from '@/app/context/window'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { connectionActions } from '../hooks/useConnectionActions'
import { useSwitcherStore } from '../state/connectionHomeStore'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const connected = () => useActiveConnectionStore.getState().active !== null

registerCommands([
  { id: 'switch-connection', get title() { return txt.connectionCommands.switchConnection }, category: 'connection', icon: ArrowLeftRight, shortcut: SHORTCUTS.switchConnection, when: connected, run: () => useSwitcherStore.getState().setOpen(true) },
  { id: 'new-window', get title() { return common.newWindow }, category: 'connection', icon: AppWindow, shortcut: SHORTCUTS.newWindow, global: true, run: () => void openAppWindow() },
  { id: 'disconnect', get title() { return txt.connectionCommands.disconnectAndGoBackTo }, category: 'connection', icon: PlugZap, when: connected, run: () => void connectionActions.disconnect() },
])
