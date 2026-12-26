import { invoke, isDesktopApp } from '@/app/api'
// Importar el mock lo inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/history.mock'
import { HISTORY_STORAGE_KEY } from '../constants/history.constants'
import type { QueryHistoryEntry } from '../types/history.types'

let imported: Promise<void> | null = null

/**
 * Una sola vez en la app de escritorio: lo que el historial guardaba antes en la ventana (localStorage) pasa a la
 * base local. Si falla, se reintenta en la próxima carga y no se borra nada.
 */
function importLegacy(): Promise<void> {
  if (!isDesktopApp()) return Promise.resolve()
  imported ??= (async () => {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    const entries = raw ? (JSON.parse(raw) as QueryHistoryEntry[]) : []
    if (Array.isArray(entries) && entries.length > 0) await invoke<number>('import_history', { entries })
    localStorage.removeItem(HISTORY_STORAGE_KEY)
  })().catch(() => {
    imported = null
  })
  return imported
}

export const listHistory = async () => {
  await importLegacy()
  return invoke<QueryHistoryEntry[]>('list_history')
}
export const addEntry = (entry: QueryHistoryEntry, max: number) => invoke<null>('add_history_entry', { entry, max })
export const deleteEntry = (id: string) => invoke<null>('delete_history_entry', { id })
export const clearHistory = () => invoke<null>('clear_history')
