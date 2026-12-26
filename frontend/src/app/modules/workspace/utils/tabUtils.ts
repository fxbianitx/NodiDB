import { getQueryTabSnapshot } from '@/app/modules/query-editor'
import { common } from '@/app/i18n'
import { txt } from '../i18n'
import type { ClosedTab, OpenTabInput, Tab } from '../types/tab.types'

/** Pestaña ya abierta equivalente (settings: única; table: misma conexión, esquema y tabla). */
export function findExistingTab(tabs: Tab[], input: OpenTabInput): Tab | undefined {
  if (input.kind === 'settings') return tabs.find((t) => t.kind === 'settings')
  if (input.kind === 'query' && input.payload?.savedQueryId)
    return tabs.find((t) => t.kind === 'query' && t.payload?.savedQueryId === input.payload?.savedQueryId)
  if (input.kind === 'table') {
    return tabs.find(
      (t) =>
        t.kind === 'table' &&
        t.connectionId === input.connectionId &&
        t.payload?.database === input.payload?.database &&
        t.payload?.schema === input.payload?.schema &&
        t.payload?.table === input.payload?.table,
    )
  }
  if (input.kind === 'er' && input.payload?.diagramId)
    return tabs.find((t) => t.kind === 'er' && t.payload?.diagramId === input.payload?.diagramId)
  if (input.kind === 'er') {
    return tabs.find(
      (t) =>
        t.kind === 'er' &&
        t.connectionId === input.connectionId &&
        t.payload?.database === input.payload?.database &&
        t.payload?.schema === input.payload?.schema &&
        t.payload?.focusTable === input.payload?.focusTable &&
        !t.payload?.diagramId,
    )
  }
  return undefined
}

/** Mantiene las fijadas al principio sin alterar el orden relativo. */
export const sortPinnedFirst = (tabs: Tab[]): Tab[] => [
  ...tabs.filter((t) => t.isPinned),
  ...tabs.filter((t) => !t.isPinned),
]

export function moveTab(tabs: Tab[], fromId: string, toId: string): Tab[] {
  const from = tabs.findIndex((t) => t.id === fromId)
  const to = tabs.findIndex((t) => t.id === toId)
  if (from < 0 || to < 0 || from === to) return tabs
  const next = [...tabs]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return sortPinnedFirst(next)
}

/** Aplica un cierre masivo y resuelve la pestaña activa resultante. */
export function removeTabs(
  tabs: Tab[],
  activeId: string | null,
  shouldRemove: (tab: Tab, index: number) => boolean,
  preferId: string | null = null,
): { tabs: Tab[]; activeTabId: string | null } {
  const remaining = tabs.filter((t, i) => !shouldRemove(t, i))
  const stillActive = activeId && remaining.some((t) => t.id === activeId)
  if (stillActive) return { tabs: remaining, activeTabId: activeId }
  const prefer = preferId && remaining.find((t) => t.id === preferId)
  return { tabs: remaining, activeTabId: prefer ? prefer.id : (remaining.at(-1)?.id ?? null) }
}

/** Título de pestaña de tabla: sin prefijo si es el esquema por defecto del motor. */
export const tableTabTitle = (schema: string, table: string, defaultSchema?: string): string =>
  schema === defaultSchema ? table : `${schema}.${table}`

/** Título de pestaña de diagrama: "ER · public" o "ER · orders". */
export const erTabTitle = (schema: string, focusTable?: string): string => `ER · ${focusTable ?? schema}`

/** Título visible: Ajustes y «Consulta N» se guardaron en el idioma de entonces y se muestran en el actual. */
export function tabTitle(tab: Pick<Tab, 'kind' | 'title'>): string {
  if (tab.kind === 'settings') return common.settings
  const n = tab.kind === 'query' ? /^(?:Consulta|Query) (\d+)$/.exec(tab.title)?.[1] : undefined
  return n ? txt.workspaceStore.query(Number(n)) : tab.title
}

export const CLOSED_STACK_CAP = 20

/** Instantánea reabrible: las consultas conservan su SQL y base de datos actuales. */
export function toClosedTab(tab: Tab): ClosedTab {
  const { id, isDirty, ...rest } = tab
  void id
  void isDirty
  if (tab.kind !== 'query') return rest
  const snap = getQueryTabSnapshot(tab.id)
  return { ...rest, payload: { ...tab.payload, sql: snap?.sql ?? tab.payload?.sql, database: snap?.database } }
}

/** Añade a la pila las pestañas que han desaparecido (última cerrada = tope). */
export function pushClosed(stack: ClosedTab[], before: Tab[], after: Tab[]): ClosedTab[] {
  const removed = before.filter((t) => t.kind !== 'welcome' && !after.some((a) => a.id === t.id))
  return removed.length ? [...stack, ...removed.map(toClosedTab)].slice(-CLOSED_STACK_CAP) : stack
}

/** Solo las consultas usan el panel inferior (Resultados/Mensajes); tablas y diagramas ya muestran sus datos. */
export const usesBottomPanel = (tab: { kind: string } | null | undefined): boolean => tab?.kind === 'query'
