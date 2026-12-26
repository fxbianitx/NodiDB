import type { Viewport } from '@xyflow/react'
import { safeLocalStorage } from '@/app/utils/deferredStorage'
import type { TableNodeType } from '../hooks/useErLayout'
import type { ErViewOptions } from '../types/er.types'
import type { LayoutResult } from '../utils/layoutGraph'

/** Distribución ya calculada de una combinación de vista/foco/ampliadas, con las posiciones arrastradas. */
export interface CachedLayout {
  result: LayoutResult
  nodes: TableNodeType[]
  moved: string[]
}

/**
 * Estado de un diagrama mientras dura la sesión de la app. Al cambiar de pestaña el diagrama se desmonta;
 * al volver se restaura tal cual (zoom, posición, vista y distribución) en lugar de recalcularse.
 */
export interface ErSession {
  started: boolean
  view?: ErViewOptions
  focusTable?: string
  expanded: string[]
  viewport?: Viewport
  layouts: Map<string, CachedLayout>
}

const sessions = new Map<string, ErSession>()

/** Lo pequeño (vista, foco, ampliadas, zoom y posición) también se guarda en local para el próximo arranque. */
const STORAGE_KEY = 'nodidb.er-views'
const MAX_STORED = 50
type Stored = Pick<ErSession, 'view' | 'focusTable' | 'expanded' | 'viewport'>

function readStored(): Record<string, Stored> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, Stored>
  } catch {
    return {}
  }
}

export function erSession(key: string): ErSession {
  let s = sessions.get(key)
  if (!s) {
    const stored = readStored()[key]
    s = { started: Boolean(stored), ...stored, expanded: stored?.expanded ?? [], layouts: new Map() }
    sessions.set(key, s)
  }
  return s
}

/** Guarda en local el estado de un diagrama (los más recientes primero; se descartan los antiguos). */
export function persistSession(key: string): void {
  const s = sessions.get(key)
  if (!s) return
  const { [key]: _old, ...rest } = readStored()
  void _old
  const entries = [[key, { view: s.view, focusTable: s.focusTable, expanded: s.expanded, viewport: s.viewport }], ...Object.entries(rest)]
  safeLocalStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, MAX_STORED))))
}
