import { Search } from 'lucide-react'
import { registerCommands } from '@/app/commands/commandRegistry'
import { emitOpenCommandPalette } from '@/app/utils/appEvents'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { common } from '@/app/i18n'

registerCommands([
  { id: 'command-palette', get title() { return common.commandPalette }, category: 'navigation', icon: Search, shortcut: SHORTCUTS.commandPalette, run: emitOpenCommandPalette },
])
