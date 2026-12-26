import { Search } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { Dialog } from '@/app/components/ui'
import { useCommandPalette } from '../hooks/useCommandPalette'
import { usePaletteItems, type PaletteHandlers } from '../hooks/usePaletteItems'
import PaletteHelp from './PaletteHelp'
import PaletteList from './PaletteList'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Paleta de comandos (⌘K): acciones, conexiones, tablas, consultas guardadas y recientes. */
export default function CommandPalette(handlers: PaletteHandlers) {
  const { open, setOpen } = useCommandPalette()
  return open ? <PaletteContent handlers={handlers} onClose={() => setOpen(false)} /> : null
}

function PaletteContent({ handlers, onClose }: { handlers: PaletteHandlers; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const { items, ensureCatalog } = usePaletteItems(query, handlers, onClose)

  useEffect(() => void ensureCatalog(), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSelected(0), [query])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setSelected((s) => Math.min(items.length - 1, s + 1))
    else if (e.key === 'ArrowUp') setSelected((s) => Math.max(0, s - 1))
    else if (e.key === 'Enter') items[selected]?.run()
    else return
    e.preventDefault()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={common.commandPalette} width={620} position="top" headerless bare>
      <div onKeyDown={onKeyDown}>
        <div className="flex h-12 items-center gap-3 border-b border-border px-4">
          <Search size={16} className="shrink-0 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={txt.commandPalette.typeACommandTableOr}
            aria-label={common.commandPalette}
            className="h-full flex-1 bg-transparent text-base text-text outline-none placeholder:text-faint"
          />
        </div>
        <PaletteList items={items} selected={selected} hasQuery={query.trim().length > 0} onHover={setSelected} onRun={(i) => i.run()} />
        <PaletteHelp />
      </div>
    </Dialog>
  )
}
