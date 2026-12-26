import { cn } from '@/app/utils/cn'
import { ER_THEMES } from '../constants/settings.constants'
import type { ErTheme } from '../types/settings.types'
import { ER_THEME_THUMBS } from './ErThemeThumbs'
import { txt } from '../i18n'

interface Props {
  value: ErTheme
  onChange: (t: ErTheme) => void
}

/** Selector del estilo del diagrama con una miniatura de cada uno. */
export default function ErThemeCards({ value, onChange }: Props) {
  return (
    <div role="radiogroup" aria-label={txt.erThemeCards.diagramStyle} className="flex flex-wrap gap-3">
      {ER_THEMES.map((o) => {
        const Thumb = ER_THEME_THUMBS[o.id]
        return (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'w-44 cursor-pointer overflow-hidden rounded-md border text-left outline-none transition-colors focus-visible:ring-1 focus-visible:ring-accent',
            value === o.id ? 'border-accent' : 'border-border hover:border-faint',
          )}
        >
          <div className="h-24 overflow-hidden border-b border-border"><Thumb /></div>
          <div className="px-2.5 py-1.5">
            <p className="text-[length:var(--fs-ui-sm)] font-medium text-text">{o.label}</p>
            <p className="text-[11px] text-muted">{o.description}</p>
          </div>
        </button>
        )
      })}
    </div>
  )
}
