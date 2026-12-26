import { useReactFlow, type Node, type Viewport } from '@xyflow/react'
import { useEffect, useMemo, useState } from 'react'
import type { ErActions, ErTableView } from '../components/ErActionsContext'
import { previewSqlOf } from '@/app/modules/connections'
import { getDiagramSettings } from '@/app/modules/settings'
import { DEFAULT_VIEW, ER_MIN_ZOOM } from '../constants/er.constants'
import { saveErLayout } from '../services/erDiagramService'
import { createErHighlightStore } from '../state/erHighlightStore'
import { erSession, persistSession } from '../state/erSessionCache'
import type { ErPositions, ErTarget, ErViewOptions, SavedDiagram, SchemaGraph } from '../types/er.types'
import { shortName } from '../utils/describe'
import { fitTarget } from '../utils/fitTarget'
import { useDiagramDocument } from './useDiagramDocument'
import { useErLayout } from './useErLayout'

export interface ErTableRef {
  connectionId: string
  database: string
  schema: string
  table: string
}

export interface ErDiagramHandlers {
  onOpenTable: (target: ErTableRef, view: ErTableView) => void
  onNewQuery: (connectionId: string, sql: string) => void
  /** Abre Ajustes › Diagrama ER (enlace "Personalizar…" de la leyenda). */
  onOpenSettings?: () => void
  /** El diagrama del esquema se guardó con nombre: la pestaña pasa a ser la del diagrama guardado. */
  onSaved?: (diagram: SavedDiagram) => void
}

interface Options extends ErDiagramHandlers {
  target: ErTarget
  graph: SchemaGraph
  saved: ErPositions | null
  diagram: SavedDiagram | null
}

/** Estado y acciones de un diagrama: vista, foco, tablas ampliadas, resaltado, encuadre y persistencia. */
const DETAIL_PANEL_WIDTH = 288

export function useErDiagram({ target, graph, saved, diagram, onOpenTable, onNewQuery, onSaved }: Options) {
  // Estado de esta pestaña en la sesión: al volver a ella se recupera tal cual.
  const sessionKey = `${target.connectionId}|${target.database}|${target.schema}|${target.focusTable ?? ''}|${target.diagramId ?? ''}`
  const [session] = useState(() => {
    const s = erSession(sessionKey)
    if (!s.viewport && diagram?.viewport) s.viewport = diagram.viewport
    return s
  })
  // Vista inicial según Ajustes › Diagrama ER.
  const [view, setView] = useState<ErViewOptions>(() => {
    if (session.view) return session.view
    if (diagram) return diagram.view
    const prefs = getDiagramSettings()
    return { ...DEFAULT_VIEW, direction: prefs.direction, mode: prefs.mode }
  })
  const [focusTable, setFocusTable] = useState(session.started ? session.focusTable : target.focusTable)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(session.expanded))
  const [legendOpen, setLegendOpen] = useState(false)
  const [store] = useState(createErHighlightStore)
  const rf = useReactFlow()
  const doc = useDiagramDocument({ target, graph, diagram })
  const manualDirection = diagram?.view.direction ?? 'RIGHT'
  const layout = useErLayout({ graph: doc.shown, view, expanded, focusTable, saved, cache: session.layouts, manualDirection })
  const persistable = !focusTable && view.direction === manualDirection
  const [viewportTick, setViewportTick] = useState(0)

  // Diagrama guardado: cada cambio (tablas, posiciones, vista, zoom) se guarda solo.
  useEffect(() => {
    if (layout.ready && persistable) doc.autosave({ positions: layout.positions(), view, viewport: session.viewport })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.ready, layout.positions, view, doc.include, viewportTick, persistable])

  useEffect(() => {
    Object.assign(session, { started: true, view, focusTable, expanded: [...expanded] })
    persistSession(sessionKey)
  }, [session, sessionKey, view, focusTable, expanded])

  useEffect(() => store.getState().setRelations(layout.visible.relations), [store, layout.visible.relations])

  // Encuadra cada vez que termina un layout nuevo (no al arrastrar). El primero no, si hay zoom/posición
  // guardados de la vez anterior: la distribución es la misma, así que la vista guardada sigue valiendo.
  const [restoredViewport] = useState(() => Boolean(session.viewport))
  /** Encuadra el diagrama; si no cabe ni con el zoom mínimo, la zona con más tablas. */
  const fit = (maxZoom?: number) => {
    const ids = fitTarget(layout.nodes, { width: window.innerWidth, height: window.innerHeight }, ER_MIN_ZOOM)
    void rf.fitView({ padding: 0.12, duration: 200, maxZoom, ...(ids && { nodes: ids.map((id) => ({ id })) }) })
  }
  useEffect(() => {
    if (layout.version === 1 && restoredViewport) return
    if (layout.version > 0) requestAnimationFrame(() => fit(1))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.version, rf, restoredViewport])

  const center = (tableId: string) => {
    const node = rf.getNode(tableId)
    if (!node) return
    const w = node.width ?? 0
    const h = node.height ?? 0
    const zoom = Math.max(rf.getZoom(), 0.9)
    // Se desplaza a la izquierda medio ancho del panel de detalle (w-72 = 288 px), que se abre a la derecha.
    void rf.setCenter(node.position.x + w / 2 + DETAIL_PANEL_WIDTH / 2 / zoom, node.position.y + h / 2, { zoom, duration: 300 })
    store.getState().setSelectedTable(tableId)
  }

  const ref = (tableId: string): ErTableRef => ({ ...target, table: shortName(tableId) })

  const actions = useMemo<ErActions>(
    () => ({
      openTable: (id, v) => onOpenTable(ref(id), v),
      newSelect: (id) => onNewQuery(target.connectionId, previewSqlOf(target.connectionId, target.schema, shortName(id))),
      focusOn: (id) => setFocusTable(shortName(id)),
      ...(doc.isSaved && {
        removeTable: (id: string) => doc.remove(id),
        addRelated: (id: string) => doc.add(doc.neighbors(id)),
      }),
      toggleExpanded: (id) =>
        setExpanded((s) => {
          const next = new Set(s)
          if (!next.delete(id)) next.add(id)
          return next
        }),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target.connectionId, target.database, target.schema, onOpenTable, onNewQuery, doc.isSaved, graph],
  )

  const search = (name: string) => {
    const id = graph.tables.find((t) => t.name === name)?.id
    if (!id) return
    // En un diagrama guardado, buscar una tabla que no está la añade.
    if (doc.include && !doc.include.has(id)) return doc.add([id])
    if (layout.visible.nodes.some((n) => n.id === id)) center(id)
    else setFocusTable(name)
  }

  const onDragStop = (moved: Node[]) => {
    if (!persistable) return
    const positions = layout.positions()
    for (const n of moved) positions[n.id] = { x: Math.round(n.position.x), y: Math.round(n.position.y) }
    layout.remember(positions)
    if (!diagram) void saveErLayout(target, positions)
  }

  const relayout = () => {
    if (persistable && !diagram) void saveErLayout(target, null)
    layout.relayout()
  }

  const zoom = (dir: 'in' | 'out' | 'fit') => {
    if (dir === 'in') void rf.zoomIn({ duration: 150 })
    else if (dir === 'out') void rf.zoomOut({ duration: 150 })
    else fit()
  }

  return {
    layout,
    store,
    /** Zoom y posición con los que se abre el lienzo (los de la última visita a la pestaña). */
    viewport: session.viewport,
    onViewportChange: (vp: Viewport) => {
      session.viewport = vp
      persistSession(sessionKey)
      if (diagram) setViewportTick((t) => t + 1)
    },
    doc,
    /** Guarda con nombre lo que se ve ahora (tablas visibles, posiciones, vista y zoom). */
    saveAs: async (name: string) => {
      const d = await doc.saveAs(name, {
        tables: layout.visible.nodes.map((n) => n.id),
        positions: layout.positions(),
        view,
        viewport: rf.getViewport(),
      })
      onSaved?.(d)
      return d
    },
    actions,
    view,
    setView: (patch: Partial<ErViewOptions>) => setView((v) => ({ ...v, ...patch })),
    focusTable,
    showAll: () => setFocusTable(undefined),
    legendOpen,
    toggleLegend: () => setLegendOpen((o) => !o),
    center,
    search,
    onDragStop,
    relayout,
    zoom,
  }
}
