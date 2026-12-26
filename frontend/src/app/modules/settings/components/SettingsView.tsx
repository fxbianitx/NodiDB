import { useEffect } from 'react'
import { cn } from '@/app/utils/cn'
import { SECTIONS } from '../constants/settings.constants'
import { useSettingsStore } from '../state/settingsStore'
import type { SettingsSection } from '../types/settings.types'
import AboutSection from './AboutSection'
import AgentsSection from './AgentsSection'
import AppearanceSection from './AppearanceSection'
import DiagramSection from './DiagramSection'
import EditorSection from './EditorSection'
import QueriesSection from './QueriesSection'
import ShortcutsSection from './ShortcutsSection'
import { txt } from '../i18n'

const VIEWS: Record<SettingsSection, () => React.ReactNode> = {
  appearance: () => <AppearanceSection />,
  diagram: () => <DiagramSection />,
  editor: () => <EditorSection />,
  queries: () => <QueriesSection />,
  agents: () => <AgentsSection />,
  shortcuts: () => <ShortcutsSection />,
  about: () => <AboutSection />,
}

/** `initialSection` + `at` permiten abrir Ajustes en una sección concreta (p. ej. desde la leyenda del diagrama). */
export default function SettingsView({ initialSection, at }: { initialSection?: SettingsSection; at?: number }) {
  const section = useSettingsStore((s) => s.lastSection)
  const setSection = useSettingsStore((s) => s.setLastSection)
  // Abrir Ajustes en una sección concreta (p. ej. desde la leyenda del diagrama); si no, la última abierta.
  useEffect(() => {
    if (initialSection && at && at !== useSettingsStore.getState().sectionRequestAt) setSection(initialSection, at)
  }, [initialSection, at, setSection])
  return (
    <div className="flex h-full bg-bg">
      <nav aria-label={txt.settingsView.settingsSections} className="flex w-44 shrink-0 flex-col gap-0.5 border-r border-border bg-sidebar p-2">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            aria-current={s.id === section}
            className={cn(
              'h-7 cursor-pointer rounded px-2 text-left text-[length:var(--fs-ui)] outline-none transition-colors focus-visible:ring-1 focus-visible:ring-accent',
              s.id === section ? 'bg-active text-text' : 'text-muted hover:bg-hover hover:text-text',
            )}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-auto p-6">
        <div className="max-w-2xl">
          <h2 className="mb-2 text-base font-semibold">{SECTIONS.find((s) => s.id === section)?.label}</h2>
          {VIEWS[section]()}
        </div>
      </div>
    </div>
  )
}
