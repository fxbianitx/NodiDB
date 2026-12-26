import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Kbd } from '@/app/components/ui'
import { windowChrome } from '@/app/context/window'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import WindowControls from './WindowControls'
import { common } from '@/app/i18n'

interface TitleBarProps {
  /** Contenido a la izquierda (tras los semáforos en macOS): selector de conexión, título… */
  left?: ReactNode
  /** Si se indica, muestra el buscador central (paleta de comandos). */
  onSearchClick?: () => void
  actions?: ReactNode
}

export default function TitleBar({ left, onSearchClick, actions }: TitleBarProps) {
  const chrome = windowChrome()
  return (
    <header
      data-tauri-drag-region
      className="flex h-9 shrink-0 select-none items-center border-b border-border bg-sidebar"
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center">
        {/* macOS: hueco para los semáforos. En el resto, un margen normal. */}
        <div data-tauri-drag-region className={chrome === 'mac' ? 'h-full w-[78px] shrink-0' : 'h-full w-3 shrink-0'} />
        <div data-tauri-drag-region className="flex min-w-0 items-center gap-2 text-[length:var(--fs-ui-sm)] font-medium">
          {left ?? <span data-tauri-drag-region className="truncate">NodiDB</span>}
        </div>
      </div>
      {onSearchClick && (
        <button
          type="button"
          onClick={onSearchClick}
          className="flex h-6 w-[420px] shrink-0 cursor-pointer items-center gap-2 rounded border border-border bg-bg px-2 text-[length:var(--fs-ui-sm)] text-muted outline-none transition-colors hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent"
        >
          <Search size={13} />
          <span className="flex-1 truncate text-left">{common.titleBar.searchTablesQueriesOrCommands}</span>
          <Kbd shortcut={SHORTCUTS.commandPalette} />
        </button>
      )}
      <div data-tauri-drag-region className={chrome === 'custom' ? 'flex h-full flex-1 items-center justify-end gap-0.5' : 'flex flex-1 items-center justify-end gap-0.5 pr-2'}>
        {actions}
        {chrome === 'custom' && <WindowControls />}
      </div>
    </header>
  )
}
