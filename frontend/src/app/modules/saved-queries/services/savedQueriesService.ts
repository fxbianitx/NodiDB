import { invoke, isDesktopApp } from '@/app/api'
// Importar el mock lo inscribe en mockRegistry; el service es la única puerta a los datos.
import { SEEDS } from '../data/saved.mock'
import { SAVED_STORAGE_KEY } from '../constants/saved.constants'
import { notifySavedQueriesChanged } from '../state/savedQueriesSync'
import type { SavedQuery, SavedQueryDraft, SavedQueryPatch } from '../types/saved-query.types'

/** Ejemplo inicial sin cambios: no se lleva a la base local. */
const isUntouchedSeed = (q: SavedQuery) => SEEDS.some((s) => s.id === q.id && s.sql === q.sql && s.name === q.name)

let imported: Promise<void> | null = null

/**
 * Una sola vez en la app de escritorio: las consultas que se guardaban antes en la ventana (localStorage) pasan a
 * la base local. Si falla, se reintenta en la próxima carga y no se borra nada.
 */
function importLegacy(): Promise<void> {
  if (!isDesktopApp()) return Promise.resolve()
  imported ??= (async () => {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY)
    const all = raw ? (JSON.parse(raw) as SavedQuery[]) : []
    const queries = Array.isArray(all) ? all.filter((q) => !isUntouchedSeed(q)) : []
    if (queries.length > 0) await invoke<number>('import_saved_queries', { queries })
    localStorage.removeItem(SAVED_STORAGE_KEY)
  })().catch(() => {
    imported = null
  })
  return imported
}

export const listSavedQueries = async () => {
  await importLegacy()
  return invoke<SavedQuery[]>('list_saved_queries')
}
/** Tras cambiar algo, las demás ventanas se ponen al día. */
async function changing<T>(job: Promise<T>): Promise<T> {
  const out = await job
  notifySavedQueriesChanged()
  return out
}

export const createSavedQuery = (data: SavedQueryDraft) => changing(invoke<SavedQuery>('save_saved_query', { data }))
export const updateSavedQuery = (id: string, data: SavedQueryPatch) => changing(invoke<SavedQuery>('save_saved_query', { id, data }))
export const deleteSavedQuery = (id: string) => changing(invoke<null>('delete_saved_query', { id }))
