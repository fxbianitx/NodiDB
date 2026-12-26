import { LoaderCircle } from 'lucide-react'
import { useEffect, useRef, type RefObject } from 'react'
import { cn } from '@/app/utils/cn'
import { shortcutLabel } from '@/app/utils/platform'
import type { LookupOption } from '../types/results.types'
import { reformatJson } from '../utils/exactJson'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Editor amplio para JSON: varias líneas, formatear y compactar. ⌘↵ aplica. */
export function JsonPanel({ text, onChange, error, areaRef }: { text: string; onChange: (text: string) => void; error: string | null; areaRef: RefObject<HTMLTextAreaElement | null> }) {
  // Aquí y no en el editor: el panel va en un portal y se monta después que la celda.
  useEffect(() => areaRef.current?.focus({ preventScroll: true }), [areaRef])
  const reformat = (indent?: number) => {
    try {
      onChange(reformatJson(text, indent))
    } catch {
      // Si no es JSON válido no se toca: el error ya se ve al aplicar.
    }
  }
  return (
    <div className="flex w-[28rem] max-w-[80vw] flex-col gap-1.5 p-2">
      <textarea
        ref={areaRef}
        aria-label={txt.cellEditorPanels.jsonValue}
        aria-invalid={Boolean(error)}
        value={text}
        spellCheck={false}
        rows={10}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'min-h-32 w-full resize-y select-text rounded border bg-bg p-2 font-mono text-[length:var(--fs-ui-sm)] leading-relaxed text-text outline-none',
          error ? 'border-error' : 'border-border focus:border-accent',
        )}
      />
      <div className="flex items-center gap-1 text-[length:var(--fs-ui-sm)]">
        <button type="button" onClick={() => reformat(2)} className="cursor-pointer rounded px-1.5 py-0.5 text-accent-text hover:bg-hover">{txt.cellEditorPanels.format}</button>
        <button type="button" onClick={() => reformat()} className="cursor-pointer rounded px-1.5 py-0.5 text-muted hover:bg-hover hover:text-text">{txt.cellEditorPanels.minify}</button>
        <span className="ml-auto text-[10px] text-faint">{txt.cellEditorPanels.applyOrCancel(shortcutLabel('mod+enter'))}</span>
      </div>
    </div>
  )
}

interface LookupPanelProps {
  label?: string
  options: LookupOption[] | null
  loading: boolean
  failed: boolean
  active: number
  current: string
  onHover: (i: number) => void
  onPick: (option: LookupOption) => void
}

/** Valores de la tabla referenciada por la clave foránea (se filtran al escribir). */
export function LookupPanel({ label, options, loading, failed, active, current, onHover, onPick }: LookupPanelProps) {
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])
  return (
    <div className="w-72 max-w-[80vw]">
      <div className="flex items-center gap-1.5 border-b border-border px-2 py-1 text-[10px] text-faint">
        <span className="truncate">{txt.cellEditorPanels.valuesOf(label ?? txt.cellEditorPanels.theReferencedTable)}</span>
        {loading && <LoaderCircle size={11} className="ml-auto shrink-0 animate-spin" />}
      </div>
      <div ref={listRef} role="listbox" aria-label={txt.cellEditorPanels.foreignKeyValues} className="max-h-64 overflow-y-auto p-1">
        {failed && <p className="px-2 py-1.5 text-[length:var(--fs-ui-sm)] text-muted">{txt.cellEditorPanels.couldntReadTheValuesYou}</p>}
        {!failed && options?.length === 0 && !loading && <p className="px-2 py-1.5 text-[length:var(--fs-ui-sm)] text-muted">{common.noMatchesDot}</p>}
        {options?.map((o, i) => (
          <div
            key={o.value}
            role="option"
            data-i={i}
            aria-selected={i === active}
            // mousedown: elige antes de que el foco salga del editor.
            onMouseDown={(e) => {
              e.preventDefault()
              onPick(o)
            }}
            onMouseMove={() => onHover(i)}
            className={cn('flex h-6 cursor-pointer items-center gap-2 rounded px-2 text-[length:var(--fs-ui-sm)]', i === active && 'bg-hover')}
          >
            <span className={cn('shrink-0 font-mono', o.value === current ? 'text-accent-text' : 'text-text')}>{o.value}</span>
            {o.label && <span className="min-w-0 flex-1 truncate text-muted">{o.label}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
