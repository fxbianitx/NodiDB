import { Columns3 } from 'lucide-react'
import { Button, DropdownMenu, type MenuEntry } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  columns: { id: string; name: string; visible: boolean }[]
  onToggle: (id: string) => void
  onShowAll: () => void
}

export default function ColumnSelector({ columns, onToggle, onShowAll }: Props) {
  const hidden = columns.filter((c) => !c.visible).length
  const items: MenuEntry[] = [
    ...columns.map((c) => ({ id: c.id, label: c.name, checked: c.visible, keepOpen: true, onSelect: () => onToggle(c.id) })),
    { id: 'all', label: txt.columnSelector.showAll, disabled: hidden === 0, pinned: true, onSelect: onShowAll },
  ]
  return (
    <DropdownMenu
      align="end"
      items={items}
      trigger={
        <Button size="sm" variant="ghost" aria-label={txt.columnSelector.visibleColumns}>
          <Columns3 size={13} />
          {common.columns}{hidden > 0 && ` (${columns.length - hidden}/${columns.length})`}
        </Button>
      }
    />
  )
}
