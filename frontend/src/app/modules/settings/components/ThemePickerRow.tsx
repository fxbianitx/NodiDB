import { Check } from 'lucide-react'
import type { ThemeId } from '@/app/context/theme/themes.registry'
import { cn } from '@/app/utils/cn'
import type { PickerRow } from './ThemePicker'
import ThemeSwatches from './ThemeSwatches'
import { txt } from '../i18n'

interface Props {
  row: PickerRow
  /** Texto buscado, ya en minúsculas: se resalta en el nombre, como en VS Code. */
  query: string
  selected: boolean
  current: boolean
  swatchId: ThemeId
  onClick: () => void
}

function Highlighted({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-accent-text">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}

/** Fila del selector de tema: muestra, nombre, detalle, ✓ si es el actual y, si abre un grupo, su etiqueta a la derecha. */
export default function ThemePickerRow({ row, query, selected, current, swatchId, onClick }: Props) {
  return (
    <div className={cn(row.separator && 'mt-1 border-t border-border pt-1 first:mt-0 first:border-t-0 first:pt-0')}>
      <div
        role="option"
        aria-selected={selected}
        onClick={onClick}
        className={cn(
          'mx-1.5 flex h-6 cursor-pointer items-center gap-2.5 rounded-sm px-2 text-[length:var(--fs-ui)]',
          selected ? 'bg-accent-soft outline outline-1 -outline-offset-1 outline-accent' : 'hover:bg-hover',
        )}
      >
        <ThemeSwatches id={swatchId} />
        <span className="min-w-0 truncate">
          <Highlighted text={row.label} query={query} />
        </span>
        {row.detail && <span className="min-w-0 truncate text-[length:var(--fs-ui-sm)] text-muted">{row.detail}</span>}
        <span className="flex-1" />
        {current && <Check size={13} className="shrink-0 text-accent-text" aria-label={txt.themePickerRow.currentTheme} />}
        {row.separator && <span className="shrink-0 text-[length:var(--fs-ui-sm)] text-muted">{row.separator}</span>}
      </div>
    </div>
  )
}
