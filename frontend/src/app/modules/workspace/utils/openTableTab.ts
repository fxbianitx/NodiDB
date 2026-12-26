import { defaultSchemaOf } from '@/app/modules/connections'
import type { InitialFilter } from '@/app/modules/table-viewer'
import { useWorkspaceStore } from '../state/workspaceStore'
import { erTabTitle, tableTabTitle } from './tabUtils'
import { common } from '@/app/i18n'

interface TableRef {
  connectionId: string
  database: string
  schema: string
  table: string
}

/** Abre (o activa) la pestaña de una tabla; si ya está abierta no se duplica. */
export function openTableTab(t: TableRef, view: string = 'data', filter?: InitialFilter): void {
  useWorkspaceStore.getState().openTab({
    kind: 'table',
    title: tableTabTitle(t.schema, t.table, defaultSchemaOf(t.connectionId)),
    connectionId: t.connectionId,
    payload: { connectionId: t.connectionId, database: t.database, schema: t.schema, table: t.table, view, at: Date.now(), ...(filter && { filter }) },
  })
}

interface SchemaRef {
  connectionId: string
  database: string
  schema: string
  /** Abre el diagrama enfocado en esta tabla y sus vecinas. */
  focusTable?: string
}

/** Abre (o activa) el diagrama ER de un esquema o de una tabla. */
export function openErTab(t: SchemaRef): void {
  useWorkspaceStore.getState().openTab({
    kind: 'er',
    title: erTabTitle(t.schema, t.focusTable),
    connectionId: t.connectionId,
    payload: { connectionId: t.connectionId, database: t.database, schema: t.schema, focusTable: t.focusTable },
  })
}

/** Abre (o activa) Ajustes en una sección concreta. */
export function openSettingsTab(section?: string): void {
  useWorkspaceStore.getState().openTab({ kind: 'settings', title: common.settings, ...(section && { payload: { section, at: Date.now() } }) })
}

interface DiagramRef {
  id: string
  name: string
  connectionId: string
  database: string
  schema: string
}

const diagramPayload = (d: DiagramRef) => ({ connectionId: d.connectionId, database: d.database, schema: d.schema, diagramId: d.id })

/** Abre (o activa) un diagrama guardado. */
export function openSavedDiagram(d: DiagramRef): void {
  useWorkspaceStore.getState().openTab({ kind: 'er', title: d.name, connectionId: d.connectionId, payload: diagramPayload(d) })
}

/** La pestaña del diagrama de un esquema pasa a ser la del diagrama recién guardado. */
export function convertToSavedDiagram(tabId: string, d: DiagramRef): void {
  useWorkspaceStore.getState().replaceTab(tabId, { title: d.name, payload: diagramPayload(d) })
}

/** Al renombrar o borrar un diagrama guardado, sus pestañas se actualizan o se cierran. */
export function syncDiagramTabs(id: string, name: string | null): void {
  const ws = useWorkspaceStore.getState()
  for (const t of ws.tabs.filter((x) => x.kind === 'er' && x.payload?.diagramId === id)) {
    if (name === null) ws.closeTab(t.id)
    else ws.renameTab(t.id, name)
  }
}
