import { SAVED_DIAGRAMS_STORAGE_KEY } from '../constants/er.constants'
import { registerMock } from '@/app/api'
import type { SavedDiagram, SavedDiagramDraft } from '../types/er.types'

/* Diagramas guardados en el navegador (modo web). En la app de escritorio van a la base local (Rust). */
const FAST: [number, number] = [10, 40]

function read(): SavedDiagram[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_DIAGRAMS_STORAGE_KEY) ?? '[]') as SavedDiagram[]
  } catch {
    return []
  }
}
const write = (list: SavedDiagram[]) => localStorage.setItem(SAVED_DIAGRAMS_STORAGE_KEY, JSON.stringify(list))

function find(id: string): SavedDiagram {
  const d = read().find((x) => x.id === id)
  if (!d) throw new Error('El diagrama ya no existe')
  return d
}

registerMock('list_saved_diagrams', () => read().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), { latency: FAST })

registerMock('get_saved_diagram', (args) => find((args as { id: string }).id), { latency: FAST })

registerMock('create_saved_diagram', (args) => {
  const now = new Date().toISOString()
  const d: SavedDiagram = { ...(args as { draft: SavedDiagramDraft }).draft, id: crypto.randomUUID(), createdAt: now, updatedAt: now }
  write([...read(), d])
  return d
}, { latency: FAST })

registerMock('update_saved_diagram', (args) => {
  const { id, patch } = args as { id: string; patch: Partial<SavedDiagramDraft> }
  const d: SavedDiagram = { ...find(id), ...patch, updatedAt: new Date().toISOString() }
  write(read().map((x) => (x.id === id ? d : x)))
  return d
}, { latency: FAST })

registerMock('delete_saved_diagram', (args) => {
  const { id } = args as { id: string }
  write(read().filter((x) => x.id !== id))
  return null
}, { latency: FAST })
