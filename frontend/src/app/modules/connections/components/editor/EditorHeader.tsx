import { AppWindow, ArrowLeftRight, CopyPlus, MoreHorizontal, Trash2 } from 'lucide-react'
import { Button, DropdownMenu, IconButton } from '@/app/components/ui'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import EngineBadge from '../EngineBadge'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

interface Props {
  form: ConnectionFormApi
  onChangeEngine?: () => void
  onDuplicate?: () => void
  onOpenInNewWindow?: () => void
  onDelete?: () => void
}

/** Cabecera del editor: motor, nombre y acciones de la conexión. */
export default function EditorHeader({ form, onChangeEngine, onDuplicate, onOpenInNewWindow, onDelete }: Props) {
  const { engine, draft } = form
  const title = form.isEditing ? draft.name || txt.editorHeader.untitled : txt.editorHeader.newConnection(engine.name)
  return (
    <header className="flex items-center gap-3 px-6 pb-3 pt-4">
      <EngineBadge engine={engine.id} size="lg" />
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-display text-[17px] font-semibold tracking-[-0.015em] text-text">{title}</h1>
        <p className="truncate text-[12px] text-muted">{engine.name} · {engine.description}</p>
      </div>
      {onChangeEngine && (
        <Button variant="ghost" onClick={onChangeEngine}><ArrowLeftRight size={13} />{txt.editorHeader.changeEngine}</Button>
      )}
      {form.isEditing && (
        <DropdownMenu
          align="end"
          trigger={<IconButton label={txt.editorHeader.moreActions}><MoreHorizontal size={15} /></IconButton>}
          items={[
            { id: 'window', label: txt.editorHeader.openInNewWindow, icon: <AppWindow size={13} />, onSelect: onOpenInNewWindow },
            { id: 'dup', label: common.duplicate, icon: <CopyPlus size={13} />, onSelect: onDuplicate },
            { id: 'sep', label: '', separator: true },
            { id: 'del', label: common.delete, icon: <Trash2 size={13} />, danger: true, onSelect: onDelete },
          ]}
        />
      )}
    </header>
  )
}
