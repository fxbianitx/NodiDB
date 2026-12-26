import { useState } from 'react'
import { SavedDiagramsList } from '@/app/modules/er-diagram'
import { SavedQueriesSidebar } from '@/app/modules/saved-queries'
import { cn } from '@/app/utils/cn'
import { useWorkspaceStore } from '../state/workspaceStore'
import { openSavedDiagram, syncDiagramTabs } from '../utils/openTableTab'
import { openSavedQuery } from '../utils/workspaceActions'
import { txt } from '../i18n'

type Section = 'queries' | 'diagrams'
const STORAGE_KEY = 'nodidb.saved-section'
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'queries', get label() { return txt.savedPanel.queries } },
  { id: 'diagrams', get label() { return txt.savedPanel.diagrams } },
]

/** Panel Guardados: consultas y diagramas, cada uno en su apartado (se recuerda el último). */
export default function SavedPanel() {
  const newQuery = useWorkspaceStore((s) => s.newQuery)
  const [section, setSection] = useState<Section>(() => (localStorage.getItem(STORAGE_KEY) === 'diagrams' ? 'diagrams' : 'queries'))
  const choose = (s: Section) => {
    setSection(s)
    localStorage.setItem(STORAGE_KEY, s)
  }

  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label={txt.savedPanel.savedItemType} className="mx-2 mb-2 flex h-6 shrink-0 items-center rounded border border-border bg-bg p-0.5">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={section === s.id}
            onClick={() => choose(s.id)}
            className={cn(
              'h-full flex-1 cursor-pointer rounded-sm text-[11px] transition-colors',
              section === s.id ? 'bg-active text-text' : 'text-muted hover:text-text',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {section === 'queries' ? (
          <SavedQueriesSidebar onOpen={openSavedQuery} onNewQuery={() => newQuery()} />
        ) : (
          <SavedDiagramsList onOpen={openSavedDiagram} onChanged={syncDiagramTabs} />
        )}
      </div>
    </div>
  )
}
