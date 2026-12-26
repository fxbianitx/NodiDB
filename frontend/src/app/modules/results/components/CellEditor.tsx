import * as RP from '@radix-ui/react-popover'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react'
import { cn } from '@/app/utils/cn'
import type { CellDraft, CellInput, LookupOption } from '../types/results.types'
import { booleanOf, booleanValues, checkDraft, optionHint, temporalHint } from '../utils/cellValue'
import { defaultFormat, isTemporal, parseTemporal } from '../utils/temporal'
import { JsonPanel, LookupPanel } from './CellEditorPanels'
import DateTimePicker from './DateTimePicker'
import { txt } from '../i18n'

interface Props {
  initial: CellDraft
  /** Cómo se edita la columna. Sin dato: texto libre. */
  input?: CellInput
  /** Cada cambio: el controlador lo guarda por si la celda desaparece al hacer scroll. */
  onDraft: (draft: CellDraft) => void
  onCommit: (draft: CellDraft, move?: 'next' | 'prev') => void
  onCancel: () => void
  /** ⌘S / Ctrl+S: aplica lo escrito y guarda. */
  onSave?: () => void
}

/**
 * Editor de una celda. Enter o salir aplica el cambio (en la fila, aún sin escribir en la base), Esc lo
 * descarta, Tab pasa a la siguiente. Según la columna: casilla (booleanos), lista (ENUM, CHECK), calendario
 * (fechas), editor amplio (JSON) o lista de valores de la tabla referenciada (claves foráneas).
 */
export default function CellEditor(props: Props) {
  const kind = props.input?.kind
  const bool = kind === 'boolean' ? booleanValues(props.input?.options) : null
  if (bool && props.input) return <BooleanEditor {...props} input={props.input} values={bool} />
  if ((kind === 'enum' || kind === 'boolean') && props.input?.options?.length) return <OptionEditor {...props} input={props.input} />
  return <TextEditor {...props} />
}

/** Espera tras la última tecla antes de buscar valores de una clave foránea. */
const LOOKUP_DELAY_MS = 200

const isSave = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's'

/** ¿El foco se va fuera del editor (celda + panel)? */
const leaving = (e: FocusEvent, ...refs: RefObject<HTMLElement | null>[]) => {
  const next = e.relatedTarget as Node | null
  return !next || !refs.some((r) => r.current?.contains(next))
}

interface FrameProps {
  children: ReactNode
  panel?: ReactNode
  error?: string | null
  rootRef: RefObject<HTMLDivElement | null>
  panelRef: RefObject<HTMLDivElement | null>
  onBlur: (e: FocusEvent) => void
  onKeyDown: (e: KeyboardEvent) => void
}

/** Marco común: ocupa la celda y, si hace falta, abre un panel flotante debajo (fuera de la celda, sin recortes). */
function Frame({ children, panel, error, rootRef, panelRef, onBlur, onKeyDown }: FrameProps) {
  // En la celda y en el panel (un portal aparte): el teclado funciona igual en los dos y nada llega a la rejilla.
  const stop = (e: SyntheticEvent) => e.stopPropagation()
  const handlers = {
    onMouseDown: stop,
    onDoubleClick: stop,
    onContextMenu: stop,
    onKeyDown: (e: KeyboardEvent) => {
      e.stopPropagation()
      onKeyDown(e)
    },
    onBlur,
  }
  return (
    <RP.Root open={Boolean(panel || error)}>
      <RP.Anchor asChild>
        <div
          ref={rootRef}
          className={cn(
            'absolute inset-0 z-[2] flex items-center gap-1 bg-panel pl-1 pr-0.5 outline outline-2 -outline-offset-2',
            error ? 'outline-error' : 'outline-accent',
          )}
          {...handlers}
        >
          {children}
        </div>
      </RP.Anchor>
      <RP.Portal>
        <RP.Content
          ref={panelRef}
          {...handlers}
          side="bottom"
          align="start"
          sideOffset={2}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="z-50 overflow-hidden rounded-md border border-border bg-panel text-text shadow-[var(--shadow-popover)] outline-none"
        >
          {error && <p role="alert" className="max-w-72 px-2 py-1.5 text-[length:var(--fs-ui-sm)] text-error">{error}</p>}
          {panel && <div className={cn(error && 'border-t border-border')}>{panel}</div>}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  )
}

function TextEditor({ initial, input, onDraft, onCommit, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)
  const kind = input?.kind
  const temporal = isTemporal(kind) ? kind : null
  // Formato del valor original (o el del motor si era NULL): el calendario escribe siempre igual.
  const [format] = useState(() => (temporal ? (parseTemporal(initial.text, temporal)?.format ?? defaultFormat(temporal)) : null))
  const nullable = input?.nullable ?? true
  const json = kind === 'json'
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const lookup = input?.lookup
  const [options, setOptions] = useState<LookupOption[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useState(-1)
  /** Hasta que se escribe algo, la lista muestra los primeros valores (no los que contienen el actual). */
  const typed = useRef(false)

  useEffect(() => {
    if (json) return // el panel se enfoca solo, cuando ya está en pantalla
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [json])

  // Clave foránea: valores que encajan con lo escrito (con una pequeña espera entre teclas).
  useEffect(() => {
    if (!lookup) return
    let cancelled = false
    setLoading(true)
    const search = typed.current && !draft.isNull ? draft.text : ''
    const timer = setTimeout(() => {
      lookup(search)
        .then((list) => {
          if (cancelled) return
          setOptions(list)
          setFailed(false)
          // Se marca solo el valor exacto: Enter no debe cambiar «5» por «15» sin que se elija con las flechas.
          setActive(list.findIndex((o) => o.value === (typed.current ? search : initial.text)))
        })
        .catch(() => !cancelled && setFailed(true))
        .finally(() => !cancelled && setLoading(false))
    }, typed.current ? LOOKUP_DELAY_MS : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [lookup, draft.text, draft.isNull]) // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next: CellDraft) => {
    typed.current = true
    setDraft(next)
    setError(null)
    onDraft(next)
  }

  const finish = (fn: () => void) => {
    if (done.current) return
    done.current = true
    fn()
  }

  /** Aplica si el valor es válido; si no, lo explica y sigue editando. */
  const tryCommit = (value: CellDraft, after?: () => void, move?: 'next' | 'prev') => {
    const checked = checkDraft(value, input)
    if (!checked.ok) return setError(checked.error)
    finish(() => {
      onCommit(checked.draft, move)
      after?.()
    })
  }

  const picked = active >= 0 && options?.[active]
  const onKeyDown = (e: KeyboardEvent) => {
    const inMain = e.target === inputRef.current
    if (isSave(e)) {
      e.preventDefault()
      tryCommit(draft, onSave)
    } else if (lookup && options?.length && inMain && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      const last = options.length - 1
      setActive((a) => (e.key === 'ArrowDown' ? Math.min(last, a + 1) : Math.max(0, a - 1)))
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      // ⌘↵ aplica también desde el editor de JSON (donde Enter es salto de línea).
      e.preventDefault()
      tryCommit(draft)
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
      e.preventDefault()
      tryCommit(picked ? { text: picked.value, isNull: false } : draft)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      finish(onCancel)
    } else if (e.key === 'Tab' && inMain) {
      e.preventDefault()
      tryCommit(draft, undefined, e.shiftKey ? 'prev' : 'next')
    }
  }

  // Al salir se aplica si es válido; si no, se aplica tal cual y la base dirá qué falla al guardar.
  const onBlur = (e: FocusEvent) => {
    if (!leaving(e, rootRef, panelRef)) return
    const checked = checkDraft(draft, input)
    finish(() => onCommit(checked.ok ? checked.draft : draft))
  }

  return (
    <Frame
      rootRef={rootRef}
      panelRef={panelRef}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      error={error}
      panel={
        temporal && format ? (
          <DateTimePicker
            kind={temporal}
            text={draft.isNull ? '' : draft.text}
            format={format}
            onChange={(text) => update({ text, isNull: false })}
            onPicked={() => inputRef.current?.focus()}
          />
        ) : json ? (
          <JsonPanel text={draft.text} error={error} areaRef={areaRef} onChange={(text) => update({ text, isNull: false })} />
        ) : lookup ? (
          <LookupPanel
            label={input?.lookupLabel}
            options={options}
            loading={loading}
            failed={failed}
            active={active}
            current={initial.isNull ? '' : initial.text}
            onHover={setActive}
            onPick={(o) => tryCommit({ text: o.value, isNull: false })}
          />
        ) : undefined
      }
    >
      <input
        ref={inputRef}
        aria-label={txt.cellEditor.newValue}
        aria-invalid={Boolean(error)}
        value={draft.text}
        placeholder={draft.isNull ? 'NULL' : temporal ? temporalHint(temporal) : lookup ? txt.cellEditor.searchOrType : ''}
        inputMode={kind === 'number' ? 'decimal' : undefined}
        onChange={(e) => update({ text: e.target.value, isNull: false })}
        spellCheck={false}
        className="min-w-0 flex-1 select-text bg-transparent font-mono text-[length:var(--fs-ui-sm)] text-text outline-none placeholder:italic placeholder:text-faint"
      />
      {nullable && (
        <button
          type="button"
          title={txt.cellEditor.leaveWithoutAValueNull}
          // mousedown: antes de que el campo pierda el foco y aplique el texto.
          onMouseDown={(e) => {
            e.preventDefault()
            finish(() => onCommit({ text: '', isNull: true }))
          }}
          className={cn('shrink-0 cursor-pointer rounded px-1 font-mono text-[10px] hover:bg-hover', draft.isNull ? 'text-accent-text' : 'text-faint')}
        >
          NULL
        </button>
      )}
    </Frame>
  )
}

/** Casilla para booleanos: Espacio o clic la marca o desmarca; Enter, Tab o salir aplican. */
function BooleanEditor({ initial, input, values, onCommit, onCancel, onSave }: Props & { input: CellInput; values: { on: string; off: string } }) {
  type State = 'on' | 'off' | 'null'
  const start: State = initial.isNull ? 'null' : initial.text === values.on || booleanOf(initial.text) === true ? 'on' : 'off'
  const [state, setState] = useState<State>(start)
  const boxRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)
  useEffect(() => boxRef.current?.focus(), [])

  const finish = (fn: () => void) => {
    if (done.current) return
    done.current = true
    fn()
  }
  const draftOf = (s: State): CellDraft => (s === 'null' ? { text: '', isNull: true } : { text: s === 'on' ? values.on : values.off, isNull: false })
  const commit = (s: State = state, after?: () => void, move?: 'next' | 'prev') =>
    finish(() => {
      onCommit(draftOf(s), move)
      after?.()
    })
  const toggle = () => setState((s) => (s === 'on' ? 'off' : 'on'))

  const onKeyDown = (e: KeyboardEvent) => {
    if (isSave(e)) {
      e.preventDefault()
      commit(state, onSave)
    } else if (e.key === ' ') {
      e.preventDefault()
      toggle()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      commit(state, undefined, e.shiftKey ? 'prev' : 'next')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      finish(onCancel)
    }
  }
  // Salir sin cambiarla la deja como estaba.
  const onBlur = (e: FocusEvent) => {
    if (!leaving(e, rootRef, panelRef)) return
    if (state === start) finish(onCancel)
    else commit()
  }
  const label = state === 'null' ? 'NULL' : optionHint(state === 'on' ? values.on : values.off, 'boolean')
  return (
    <Frame rootRef={rootRef} panelRef={panelRef} onBlur={onBlur} onKeyDown={onKeyDown}>
      <button
        ref={boxRef}
        type="button"
        role="checkbox"
        aria-checked={state === 'null' ? 'mixed' : state === 'on'}
        aria-label={txt.cellEditor.value}
        onClick={toggle}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 outline-none"
      >
        <span
          aria-hidden
          className={cn(
            'flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border',
            state === 'on' ? 'border-accent bg-accent text-accent-fg' : 'border-muted bg-bg',
          )}
        >
          {state === 'on' && <Check size={10} strokeWidth={3} />}
          {state === 'null' && <span className="h-px w-2 bg-muted" />}
        </span>
        <span className={cn('truncate font-mono text-[length:var(--fs-ui-sm)]', state === 'null' ? 'italic text-faint' : 'text-text')}>{label}</span>
      </button>
      {input.nullable && (
        <button
          type="button"
          title={txt.cellEditor.leaveWithoutAValueNull}
          onMouseDown={(e) => {
            e.preventDefault()
            commit('null')
          }}
          className={cn('shrink-0 cursor-pointer rounded px-1 font-mono text-[10px] hover:bg-hover', state === 'null' ? 'text-accent-text' : 'text-faint')}
        >
          NULL
        </button>
      )}
    </Frame>
  )
}

/** Lista de valores permitidos (ENUM, CHECK `IN`, booleano), con NULL si la columna lo admite. */
function OptionEditor({ initial, input, onCommit, onCancel, onSave }: Props & { input: CellInput }) {
  const items: (string | null)[] = [...(input.options ?? []), ...(input.nullable ? [null] : [])]
  const current = initial.isNull ? items.indexOf(null) : items.indexOf(initial.text)
  const [active, setActive] = useState(Math.max(0, current))
  const listRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const done = useRef(false)
  /** El usuario movió la selección con el teclado (si no, salir no cambia nada). */
  const moved = useRef(false)
  const move = (fn: (a: number) => number) => {
    moved.current = true
    setActive(fn)
  }

  useEffect(() => listRef.current?.focus(), [])
  useEffect(() => {
    panelRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const finish = (fn: () => void) => {
    if (done.current) return
    done.current = true
    fn()
  }

  const choose = (i: number, after?: () => void, move?: 'next' | 'prev') => {
    if (i < 0 || i >= items.length) return
    const v = items[i]
    finish(() => {
      onCommit(v === null ? { text: '', isNull: true } : { text: v, isNull: false }, move)
      after?.()
    })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const last = items.length - 1
    if (isSave(e)) {
      e.preventDefault()
      choose(active, onSave)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      move((a) => (e.key === 'ArrowDown' ? Math.min(last, a + 1) : Math.max(0, a - 1)))
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      move(() => (e.key === 'Home' ? 0 : last))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      choose(active, undefined, e.shiftKey ? 'prev' : 'next')
    } else if (e.key === 'Escape') {
      e.preventDefault()
      finish(onCancel)
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Una letra salta a la siguiente opción que empieza por ella.
      const k = e.key.toLowerCase()
      const order = items.map((_, n) => (active + 1 + n) % items.length)
      const hit = order.find((i) => (items[i] ?? 'null').toLowerCase().startsWith(k))
      if (hit !== undefined) move(() => hit)
    }
  }

  // Un clic fuera aplica la opción elegida con el teclado; si no se movió, la celda queda como estaba
  // (aunque su valor actual no esté en la lista).
  const onBlur = (e: FocusEvent) => {
    if (!leaving(e, rootRef, panelRef)) return
    if (moved.current) choose(active)
    else finish(onCancel)
  }

  const label = (v: string | null) => v ?? 'NULL'
  return (
    <Frame
      rootRef={rootRef}
      panelRef={panelRef}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      panel={
        <div role="listbox" aria-label={txt.cellEditor.allowedValues} className="max-h-64 min-w-40 overflow-y-auto p-1">
          {items.map((v, i) => {
            const hint = v === null ? null : optionHint(v, input.kind)
            return (
              <div
                key={v ?? '\u0000null'}
                role="option"
                data-i={i}
                aria-selected={i === active}
                // mousedown: elige antes de que el foco salga del editor.
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(i)
                }}
                onMouseMove={() => setActive(i)}
                className={cn(
                  'flex h-6 cursor-pointer items-center gap-2 rounded px-2 font-mono text-[length:var(--fs-ui-sm)]',
                  i === active && 'bg-hover',
                  v === null ? 'italic text-faint' : 'text-text',
                )}
              >
                <span className="flex w-3 shrink-0 justify-center">{i === current && <Check size={12} className="text-accent-text" />}</span>
                <span className="min-w-0 flex-1 truncate">{label(v)}</span>
                {hint && <span className="font-sans text-[10px] text-faint">{hint}</span>}
              </div>
            )
          })}
        </div>
      }
    >
      <div ref={listRef} tabIndex={0} role="combobox" aria-expanded aria-label={txt.cellEditor.pickAValue} className="flex min-w-0 flex-1 items-center gap-1 outline-none">
        <span className={cn('min-w-0 flex-1 truncate font-mono text-[length:var(--fs-ui-sm)]', items[active] === null ? 'italic text-faint' : 'text-text')}>
          {label(items[active] ?? null)}
        </span>
        <ChevronDown size={12} className="shrink-0 text-muted" />
      </div>
    </Frame>
  )
}
