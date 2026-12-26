import { matchesText } from '@/app/utils/searchText'
import { useMemo, useState } from 'react'
import { categoryLabel, getCommands } from '@/app/commands/commandRegistry'
import { Kbd, SearchInput } from '@/app/components/ui'
import { useLocale } from '@/app/i18n'
import { alternateShortcuts } from '@/app/utils/shortcuts'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Tabla de solo lectura con todos los comandos del registro y su atajo. */
export default function ShortcutsSection() {
  const locale = useLocale()
  const [q, setQ] = useState('')
  const rows = useMemo(() => {
    const needle = q.trim()
    return getCommands()
      .filter((c) => !needle || matchesText(`${c.title} ${categoryLabel(c.category)} ${c.shortcut ?? ''}`, needle))
      .sort((a, b) => categoryLabel(a.category).localeCompare(categoryLabel(b.category)) || a.title.localeCompare(b.title))
  }, [q, locale]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-3">
      <SearchInput className="w-72" placeholder={txt.shortcutsSection.searchCommands} aria-label={txt.shortcutsSection.searchCommands2} value={q} onValueChange={setQ} />
      <table className="w-full border-collapse text-[length:var(--fs-ui-sm)]">
        <thead>
          <tr className="border-b border-border text-left"><th className="section-label h-7 font-medium">{txt.shortcutsSection.command}</th><th className="section-label h-7 font-medium">{txt.shortcutsSection.category}</th><th className="section-label h-7 text-right font-medium">{txt.shortcutsSection.shortcut}</th></tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-b border-border hover:bg-hover">
              <td className="h-7">{c.title}</td>
              <td className="h-7 text-muted">{categoryLabel(c.category)}</td>
              <td className="h-7 text-right">
                {c.shortcut ? (
                  <span className="inline-flex items-center gap-1.5">
                    {[c.shortcut, ...alternateShortcuts(c.shortcut)].map((s, i) => (
                      <span key={s} className="inline-flex items-center gap-1.5">
                        {i > 0 && <span className="text-faint">{txt.shortcutsSection.or}</span>}
                        <Kbd shortcut={s} />
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="text-faint">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="text-[length:var(--fs-ui-sm)] text-muted">{common.noMatchesDot}</p>}
    </div>
  )
}
