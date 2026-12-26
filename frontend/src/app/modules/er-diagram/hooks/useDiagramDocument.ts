import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useSavedDiagramsStore } from '../state/savedDiagramsStore'
import type { ErPositions, ErTarget, ErViewOptions, ErViewport, SavedDiagram, SchemaGraph } from '../types/er.types'
import { txt } from '../i18n'

interface Options {
  target: ErTarget
  graph: SchemaGraph
  /** Diagrama guardado que se está editando (null = diagrama del esquema, sin guardar). */
  diagram: SavedDiagram | null
}

const AUTOSAVE_MS = 800

/**
 * Lo que hace de un diagrama un "documento": qué tablas incluye, guardarlo con nombre
 * y el autoguardado de los cambios (tablas, posiciones, vista y zoom).
 */
export function useDiagramDocument({ target, graph, diagram }: Options) {
  const [include, setInclude] = useState<ReadonlySet<string> | null>(() => (diagram ? new Set(diagram.tables) : null))

  const shown = useMemo<SchemaGraph>(() => {
    if (!include) return graph
    return {
      tables: graph.tables.filter((t) => include.has(t.id)),
      relations: graph.relations.filter((r) => include.has(r.fromTable) && include.has(r.toTable)),
    }
  }, [graph, include])

  /** Tablas del diagrama guardado que ya no existen en la base de datos. */
  const missing = useMemo(
    () => (include ? [...include].filter((id) => !graph.tables.some((t) => t.id === id)) : []),
    [graph, include],
  )

  const add = (ids: string[]) => setInclude((s) => (s ? new Set([...s, ...ids]) : s))
  const remove = (id: string) =>
    setInclude((s) => {
      if (!s || s.size <= 1) return s
      const next = new Set(s)
      next.delete(id)
      return next
    })
  /** Vecinas directas (padres e hijas) de una tabla, para "Añadir relacionadas". */
  const neighbors = (id: string) =>
    graph.relations.flatMap((r) => (r.fromTable === id ? [r.toTable] : r.toTable === id ? [r.fromTable] : []))

  const { create, update } = useSavedDiagramsStore.getState()

  /** Guarda el diagrama actual con nombre (desde un diagrama del esquema). */
  const saveAs = (name: string, snapshot: { tables: string[]; positions: ErPositions; view: ErViewOptions; viewport?: ErViewport }) =>
    create({ name, connectionId: target.connectionId, database: target.database, schema: target.schema, ...snapshot })

  // Autoguardado: cada cambio se escribe poco después de hacerlo; si nada cambió, no se escribe.
  const lastSaved = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<(() => void) | null>(null)
  const autosave = (snapshot: { positions: ErPositions; view: ErViewOptions; viewport?: ErViewport }) => {
    if (!diagram || !include) return
    const data = { tables: [...include].sort(), ...snapshot }
    const json = JSON.stringify(data)
    if (lastSaved.current === null) lastSaved.current = JSON.stringify({ tables: [...diagram.tables].sort(), positions: diagram.positions, view: diagram.view, viewport: diagram.viewport })
    if (json === lastSaved.current) return
    if (timer.current) clearTimeout(timer.current)
    pending.current = () => {
      pending.current = null
      lastSaved.current = json
      update(diagram.id, data).catch(() => toast.error(txt.useDiagramDocument.couldntSaveTheDiagram))
    }
    timer.current = setTimeout(() => pending.current?.(), AUTOSAVE_MS)
  }
  // Al cerrar o cambiar de pestaña, lo pendiente se guarda en el acto.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
    pending.current?.()
  }, [])

  return { include, shown, missing, add, remove, neighbors, saveAs, autosave, isSaved: Boolean(diagram) }
}

export type DiagramDocument = ReturnType<typeof useDiagramDocument>
