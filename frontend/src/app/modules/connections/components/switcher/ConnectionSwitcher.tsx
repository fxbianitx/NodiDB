import * as RM from '@radix-ui/react-dropdown-menu'
import { AppWindow, ChevronDown, PlugZap } from 'lucide-react'
import { ConnectionDot } from '@/app/components/shared'
import { Kbd } from '@/app/components/ui'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { useConnections } from '../../hooks/useConnections'
import { useSwitcherStore } from '../../state/connectionHomeStore'
import SwitcherItem from './SwitcherItem'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

const item = 'flex h-7 cursor-default select-none items-center gap-2 rounded px-2 text-[length:var(--fs-ui)] text-text outline-none data-[highlighted]:bg-hover'

/**
 * Chip de la conexión en la barra superior. Al pulsarlo permite cambiar de conexión
 * (se cierran las pestañas de la anterior y se cargan las de la nueva), abrir otra en
 * una ventana nueva o volver a la pantalla de conexiones.
 */
export default function ConnectionSwitcher() {
  const { active } = useActiveConnection()
  const c = useConnections()
  const { open, setOpen } = useSwitcherStore()
  if (!active) return null

  return (
    <RM.Root open={open} onOpenChange={setOpen}>
      <RM.Trigger asChild>
        <button
          type="button"
          aria-label={txt.connectionSwitcher.connectionSwitchConnection(active.name)}
          className="-ml-1.5 flex h-6 min-w-0 cursor-pointer items-center gap-2 rounded px-1.5 text-[length:var(--fs-ui-sm)] font-medium text-text outline-none transition-colors hover:bg-hover focus-visible:ring-1 focus-visible:ring-accent data-[state=open]:bg-hover"
        >
          <ConnectionDot color={active.color} />
          <span className="truncate">{active.name}</span>
          <ChevronDown size={12} className="shrink-0 text-muted" />
        </button>
      </RM.Trigger>
      <RM.Portal>
        <RM.Content align="start" sideOffset={6} className="z-50 w-[340px] rounded-lg border border-border bg-panel p-1 shadow-[var(--shadow-menu)]">
          <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
            <span className="section-label">{txt.connectionSwitcher.switchConnection}</span>
            <Kbd shortcut={SHORTCUTS.switchConnection} />
          </div>
          <p className="px-2 pb-1.5 text-[11px] text-faint">{txt.connectionSwitcher.thisConnectionsTabsAreSaved}</p>
          <div className="max-h-[320px] overflow-auto">
            {c.groups.map((g) => (
              <RM.Group key={g.folder}>
                <RM.Label className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-faint">{g.folder}</RM.Label>
                {g.connections.map((conn) => (
                  <SwitcherItem
                    key={conn.id}
                    connection={conn}
                    current={conn.id === active.id}
                    status={c.statusOf(conn.id)}
                    onSwitch={() => void c.connect(conn)}
                    onNewWindow={() => {
                      setOpen(false)
                      void c.openInNewWindow(conn)
                    }}
                  />
                ))}
              </RM.Group>
            ))}
          </div>
          <RM.Separator className="my-1 h-px bg-border" />
          <RM.Item className={item} onSelect={() => void c.openInNewWindow()}>
            <AppWindow size={13} className="text-muted" /><span className="flex-1">{common.newWindow}</span><Kbd shortcut={SHORTCUTS.newWindow} />
          </RM.Item>
          <RM.Item className={item} onSelect={() => void c.disconnect()}>
            <PlugZap size={13} className="text-muted" /><span className="flex-1">{txt.connectionSwitcher.disconnectAndManageConnections}</span>
          </RM.Item>
        </RM.Content>
      </RM.Portal>
    </RM.Root>
  )
}
