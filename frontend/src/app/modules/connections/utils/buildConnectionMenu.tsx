import { AppWindow, Copy, CopyPlus, FolderInput, Pencil, Plug, PlugZap, Trash2 } from 'lucide-react'
import type { MenuEntry } from '@/app/components/ui'
import { getEngine } from '../engines/registry'
import type { Connection, ConnectionStatus } from '../types/connection.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export interface ConnectionMenuHandlers {
  onConnect: (c: Connection) => void
  onDisconnect: (c: Connection) => void
  onOpenInNewWindow: (c: Connection) => void
  onEdit: (c: Connection) => void
  onDuplicate: (c: Connection) => void
  onCopyHost: (c: Connection) => void
  onMove: (c: Connection) => void
  onDelete: (c: Connection) => void
}

export function buildConnectionMenu(c: Connection, status: ConnectionStatus, h: ConnectionMenuHandlers): MenuEntry[] {
  const connected = status === 'connected'
  return [
    connected
      ? { id: 'disconnect', label: txt.buildConnectionMenu.disconnect, icon: <PlugZap size={13} />, onSelect: () => h.onDisconnect(c) }
      : { id: 'connect', label: txt.buildConnectionMenu.connect, icon: <Plug size={13} />, disabled: status === 'connecting', onSelect: () => h.onConnect(c) },
    { id: 'window', label: txt.buildConnectionMenu.openInNewWindow, icon: <AppWindow size={13} />, onSelect: () => h.onOpenInNewWindow(c) },
    { id: 'sep1', label: '', separator: true },
    { id: 'edit', label: txt.buildConnectionMenu.edit, icon: <Pencil size={13} />, onSelect: () => h.onEdit(c) },
    { id: 'duplicate', label: common.duplicate, icon: <CopyPlus size={13} />, onSelect: () => h.onDuplicate(c) },
    { id: 'copy', label: txt.buildConnectionMenu.copyHost, icon: <Copy size={13} />, disabled: getEngine(c.engine).transport === 'file' || !c.host, onSelect: () => h.onCopyHost(c) },
    { id: 'move', label: common.moveToFolderMenu, icon: <FolderInput size={13} />, onSelect: () => h.onMove(c) },
    { id: 'sep2', label: '', separator: true },
    { id: 'delete', label: common.delete, icon: <Trash2 size={13} />, danger: true, onSelect: () => h.onDelete(c) },
  ]
}
