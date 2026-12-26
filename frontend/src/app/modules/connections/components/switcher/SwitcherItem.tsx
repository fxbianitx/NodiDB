import * as RM from '@radix-ui/react-dropdown-menu'
import { AppWindow, Check, Loader2 } from 'lucide-react'
import { ConnectionDot } from '@/app/components/shared'
import { Tooltip } from '@/app/components/ui'
import type { Connection, ConnectionStatus } from '../../types/connection.types'
import { connectionAddress } from '../../utils/connectionMapper'
import EngineBadge from '../EngineBadge'
import EnvironmentBadge from '../EnvironmentBadge'
import { txt } from '../../i18n'

interface Props {
  connection: Connection
  current: boolean
  status: ConnectionStatus
  onSwitch: () => void
  onNewWindow: () => void
}

/** Fila del selector: cambiar aquí (clic) o abrir en una ventana nueva (botón a la derecha). */
export default function SwitcherItem({ connection: c, current, status, onSwitch, onNewWindow }: Props) {
  return (
    <RM.Item
      onSelect={onSwitch}
      className="group relative flex h-9 cursor-default select-none items-center gap-2.5 rounded px-2 outline-none data-[highlighted]:bg-hover"
    >
      <ConnectionDot color={c.color} />
      <EngineBadge engine={c.engine} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[length:var(--fs-ui)] leading-4 text-text">{c.name}</span>
        <span className="block truncate font-mono text-[10.5px] leading-[13px] text-faint">{connectionAddress(c)}</span>
      </span>
      <EnvironmentBadge connection={c} />
      {status === 'connecting' && <Loader2 size={12} className="animate-spin text-muted" />}
      {current ? (
        <Check size={13} className="text-accent-text" aria-label={txt.switcherItem.currentConnection} />
      ) : (
        <Tooltip content={txt.switcherItem.openInNewWindow}>
          <button
            type="button"
            aria-label={txt.switcherItem.openInANewWindow(c.name)}
            onClick={(e) => {
              e.stopPropagation()
              e.preventDefault()
              onNewWindow()
            }}
            className="flex size-6 cursor-pointer items-center justify-center rounded text-muted opacity-0 outline-none hover:bg-active hover:text-text focus-visible:opacity-100 group-data-[highlighted]:opacity-100"
          >
            <AppWindow size={13} />
          </button>
        </Tooltip>
      )}
    </RM.Item>
  )
}
