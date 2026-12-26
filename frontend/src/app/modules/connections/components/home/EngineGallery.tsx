import { matchesText } from '@/app/utils/searchText'
import { useState } from 'react'
import { SearchInput } from '@/app/components/ui'
import { getEngineCategories, getEngines } from '../../engines/registry'
import type { DbEngine } from '../../types/connection.types'
import EngineBadge from '../EngineBadge'
import { txt } from '../../i18n'

interface Props {
  onPick: (engine: DbEngine) => void
}

/** Primer paso de una conexión nueva: elegir el motor. */
export default function EngineGallery({ onPick }: Props) {
  const [query, setQuery] = useState('')
  const q = query.trim()
  const matches = getEngines().filter((e) => !q || matchesText(`${e.name} ${e.description}`, q))
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-[760px] px-8 py-8">
        <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-text">{txt.engineGallery.newConnection}</h1>
        <p className="mt-1 text-[13px] text-muted">{txt.engineGallery.whichDatabaseDoYouWant}</p>
        <SearchInput autoFocus className="mt-5 w-72" placeholder={txt.engineGallery.searchEngines} aria-label={txt.engineGallery.searchEngines2} value={query} onValueChange={setQuery} />
        {getEngineCategories().map((cat) => {
          // Los disponibles primero; los demás, visibles pero deshabilitados.
          const list = matches.filter((e) => e.category === cat.id).sort((a, b) => Number(!!a.comingSoon) - Number(!!b.comingSoon))
          if (list.length === 0) return null
          return (
            <section key={cat.id} className="mt-6">
              <h2 className="section-label mb-2">{cat.label}</h2>
              <div className="grid grid-cols-3 gap-2">
                {list.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    disabled={e.comingSoon}
                    onClick={() => onPick(e.id)}
                    className="group flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-panel p-3 text-left outline-none transition-colors hover:border-accent/40 hover:bg-hover/60 focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-default disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-panel"
                  >
                    <EngineBadge engine={e.id} size="lg" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[13px] font-medium text-text">
                        {e.name}
                        {e.comingSoon && <span className="rounded bg-hover px-1.5 py-px text-[10.5px] font-normal text-muted">{txt.engineGallery.comingSoon}</span>}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-muted">{e.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )
        })}
        {matches.length === 0 && <p className="mt-8 text-[13px] text-faint">{txt.engineGallery.noEngineMatches(query)}</p>}
      </div>
    </div>
  )
}
