import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import type { QueryHistoryEntry } from '@/app/modules/history'
import { insertIntoActiveEditor } from '@/app/modules/query-editor'
import { openSaveQueryDialog, type SavedQuery } from '@/app/modules/saved-queries'
import { useWorkspaceStore } from '../state/workspaceStore'

const store = () => useWorkspaceStore.getState()

/** Abre una consulta guardada; si ya hay una pestaña vinculada, solo la activa. */
export function openSavedQuery(q: SavedQuery): void {
  store().openTab({
    kind: 'query',
    title: q.name,
    connectionId: q.connectionId ?? useActiveConnectionStore.getState().active?.id,
    payload: { sql: q.sql, savedQueryId: q.id },
  })
}

export const openHistoryEntry = (e: QueryHistoryEntry): void => void store().newQuery(e.connectionId, e.sql)

/** Inserta el SQL en el editor visible; si no hay ninguno abre una pestaña nueva. */
export function insertHistoryEntry(e: QueryHistoryEntry): void {
  if (!insertIntoActiveEditor(`${e.sql}\n`)) openHistoryEntry(e)
}

export const saveHistoryAsQuery = (e: QueryHistoryEntry): void =>
  openSaveQueryDialog({ sql: e.sql, connectionId: e.connectionId, connectionName: e.connectionName })
