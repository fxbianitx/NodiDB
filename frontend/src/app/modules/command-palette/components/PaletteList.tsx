import { SearchX } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { EmptyState } from '@/app/components/shared'
import { groupLabel } from '../constants/palette.constants'
import type { PaletteItem } from '../types/palette.types'
import PaletteRow from './PaletteRow'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  items: PaletteItem[]
  selected: number
  hasQuery: boolean
  onHover: (i: number) => void
  onRun: (item: PaletteItem) => void
}

export default function PaletteList({ items, selected, hasQuery, onHover, onRun }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, items])

  if (items.length === 0) {
    return hasQuery ? <EmptyState icon={SearchX} title={common.noResults} description={txt.paletteList.tryDifferentWordsOrA} className="py-8" /> : null
  }
  return (
    <div ref={ref} role="listbox" aria-label={common.results} className="max-h-[360px] overflow-auto py-1">
      {items.map((item, i) => (
        <div key={item.id}>
          {(i === 0 || items[i - 1].group !== item.group) && <p className="section-label px-3 pb-1 pt-2">{groupLabel(item.group)}</p>}
          <PaletteRow item={item} selected={i === selected} onHover={() => onHover(i)} onRun={() => onRun(item)} />
        </div>
      ))}
    </div>
  )
}
