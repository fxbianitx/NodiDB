import { invoke, isDesktopApp } from '@/app/api'
// Importar el mock lo inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/erDiagram.mock'
import '../data/savedDiagrams.mock'
import { LAYOUT_STORAGE_PREFIX, SAVED_DIAGRAMS_STORAGE_KEY } from '../constants/er.constants'
import type { ErPositions, ErTarget, SavedDiagram, SavedDiagramDraft, SchemaGraph } from '../types/er.types'

type SchemaRef = Pick<ErTarget, 'connectionId' | 'database' | 'schema'>
type LegacyLayout = SchemaRef & { positions: ErPositions }

const ref = ({ connectionId, database, schema }: SchemaRef) => ({ connectionId, database, schema })

/** `nodidb.er-layout:<conexión>:<base>:<esquema>`. La conexión es un id sin «:»; si la base o el esquema lo
 * llevan, se corta en el último (lo más habitual: el esquema no lo lleva). */
export function parseLegacyLayoutKey(key: string): SchemaRef | null {
  const rest = key.slice(LAYOUT_STORAGE_PREFIX.length + 1)
  const first = rest.indexOf(':')
  const last = rest.lastIndexOf(':')
  if (!key.startsWith(`${LAYOUT_STORAGE_PREFIX}:`) || first <= 0 || last === first) return null
  return { connectionId: rest.slice(0, first), database: rest.slice(first + 1, last), schema: rest.slice(last + 1) }
}

const readJson = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

let imported: Promise<void> | null = null

/**
 * Una sola vez en la app de escritorio: los diagramas y posiciones que se guardaban antes en la ventana
 * (localStorage) pasan a la base local. Si falla, se reintenta en la próxima carga y no se borra nada.
 */
function importLegacy(): Promise<void> {
  if (!isDesktopApp()) return Promise.resolve()
  imported ??= (async () => {
    const saved = readJson<SavedDiagram[]>(SAVED_DIAGRAMS_STORAGE_KEY)
    const layoutKeys = Object.keys(localStorage).filter((k) => k.startsWith(`${LAYOUT_STORAGE_PREFIX}:`))
    const layouts: LegacyLayout[] = layoutKeys.flatMap((k) => {
      const at = parseLegacyLayoutKey(k)
      const positions = readJson<ErPositions>(k)
      return at && positions && typeof positions === 'object' ? [{ ...at, positions }] : []
    })
    const diagrams = Array.isArray(saved) ? saved : []
    if (diagrams.length > 0 || layouts.length > 0) await invoke<number>('import_diagrams', { saved: diagrams, layouts })
    localStorage.removeItem(SAVED_DIAGRAMS_STORAGE_KEY)
    layoutKeys.forEach((k) => localStorage.removeItem(k))
  })().catch(() => {
    imported = null
  })
  return imported
}

export const getSchemaRelations = (t: SchemaRef) => invoke<SchemaGraph>('get_schema_relations', ref(t))

export const getErLayout = async (t: SchemaRef) => {
  await importLegacy()
  return invoke<ErPositions | null>('get_er_layout', ref(t))
}

/** null borra las posiciones guardadas ("Reorganizar"). */
export const saveErLayout = (t: SchemaRef, positions: ErPositions | null) =>
  invoke<null>('save_er_layout', { ...ref(t), positions })

export const listSavedDiagrams = async () => {
  await importLegacy()
  return invoke<SavedDiagram[]>('list_saved_diagrams')
}
export const getSavedDiagram = async (id: string) => {
  await importLegacy()
  return invoke<SavedDiagram>('get_saved_diagram', { id })
}
export const createSavedDiagram = (draft: SavedDiagramDraft) => invoke<SavedDiagram>('create_saved_diagram', { draft })
export const updateSavedDiagram = (id: string, patch: Partial<SavedDiagramDraft>) =>
  invoke<SavedDiagram>('update_saved_diagram', { id, patch })
export const deleteSavedDiagram = (id: string) => invoke<null>('delete_saved_diagram', { id })
