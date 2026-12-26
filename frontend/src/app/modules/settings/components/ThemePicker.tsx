import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Dialog } from '@/app/components/ui'
import type { ThemePreference } from '@/app/context/theme/ThemeContext'
import { resolveTheme } from '@/app/context/theme/themePreference'
import type { ThemeId } from '@/app/context/theme/themes.registry'
import { useThemeSetting, type ThemeOption } from '../hooks/useThemeSetting'
import { useThemePickerStore } from '../state/themePickerStore'
import ThemePickerRow from './ThemePickerRow'
import { txt } from '../i18n'

/** Fila del selector; `separator` es la etiqueta del grupo que empieza en ella (como en VS Code). */
export type PickerRow = ThemeOption & { separator?: string }

/**
 * Selector de tema como «Preferencias: Tema de color» de VS Code: caja de búsqueda arriba, lista por grupos
 * (automático, temas oscuros, temas claros) con la etiqueta a la derecha, vista previa al moverse con las flechas,
 * Intro guarda y Esc vuelve al tema que había.
 */
export default function ThemePicker() {
  const open = useThemePickerStore((s) => s.open)
  const setOpen = useThemePickerStore((s) => s.setOpen)
  return open ? <PickerContent onClose={() => setOpen(false)} /> : null
}

function PickerContent({ onClose }: { onClose: () => void }) {
  const { preference, setPreference, preview, systemThemes, systemOption, darkOptions, lightOptions } = useThemeSetting()
  const [query, setQuery] = useState('')
  const sections = [
    { label: txt.themePicker.automatic, options: [systemOption] },
    { label: txt.themePicker.darkThemes, options: darkOptions },
    { label: txt.themePicker.lightThemes, options: lightOptions },
  ]
  const rowsFor = (q: string): PickerRow[] => {
    const needle = q.trim().toLowerCase()
    return sections.flatMap((s) => {
      const hits = s.options.filter((o) => o.label.toLowerCase().includes(needle))
      return hits.map((o, i) => ({ ...o, separator: i === 0 ? s.label : undefined }))
    })
  }
  const rows = rowsFor(query)
  const [selected, setSelected] = useState(() => Math.max(0, rows.findIndex((r) => r.value === preference)))
  const listRef = useRef<HTMLDivElement>(null)

  const previewOf = (v: ThemePreference): ThemeId => resolveTheme(v, systemThemes, window.matchMedia('(prefers-color-scheme: dark)').matches)
  const focus = (i: number, list: PickerRow[] = rows) => {
    const row = list[i]
    if (!row) return
    setSelected(i)
    preview(previewOf(row.value))
  }
  const close = () => {
    preview(null)
    onClose()
  }
  const choose = (v: ThemePreference) => {
    setPreference(v)
    onClose()
  }
  const search = (q: string) => {
    setQuery(q)
    focus(0, rowsFor(q))
  }

  // Con llaves: en Chromium reciente scrollIntoView devuelve una promesa y un efecto solo puede devolver su limpieza.
  useEffect(() => {
    void listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const onKeyDown = (e: KeyboardEvent) => {
    const last = rows.length - 1
    if (e.key === 'ArrowDown') focus(selected >= last ? 0 : selected + 1)
    else if (e.key === 'ArrowUp') focus(selected <= 0 ? last : selected - 1)
    else if (e.key === 'PageDown' || e.key === 'End') focus(e.key === 'End' ? last : Math.min(last, selected + 8))
    else if (e.key === 'PageUp' || e.key === 'Home') focus(e.key === 'Home' ? 0 : Math.max(0, selected - 8))
    else if (e.key === 'Enter' && rows[selected]) choose(rows[selected].value)
    else return
    e.preventDefault()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && close()} title={txt.themePicker.chooseAColorTheme} width={560} position="top" headerless bare>
      <div onKeyDown={onKeyDown} className="flex flex-col">
        <div className="p-1.5">
          <input
            autoFocus
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder={txt.themePicker.chooseAColorThemeTo}
            aria-label={txt.themePicker.searchColorThemes}
            aria-controls="theme-picker-list"
            className="h-[26px] w-full rounded-sm border border-border bg-bg px-2 text-[length:var(--fs-ui)] text-text outline-none placeholder:text-faint focus:border-accent"
          />
        </div>
        <div ref={listRef} id="theme-picker-list" role="listbox" aria-label={txt.themePicker.colorThemes} className="max-h-[min(440px,60vh)] overflow-y-auto pb-1.5">
          {rows.map((r, i) => (
            <ThemePickerRow
              key={r.value}
              row={r}
              query={query.trim().toLowerCase()}
              selected={i === selected}
              current={r.value === preference}
              swatchId={r.value === 'system' ? previewOf('system') : r.value}
              onClick={() => choose(r.value)}
            />
          ))}
          {rows.length === 0 && <p className="px-3 py-2 text-[length:var(--fs-ui)] text-muted">{txt.themePicker.noThemeMatches(query.trim())}</p>}
        </div>
      </div>
    </Dialog>
  )
}
