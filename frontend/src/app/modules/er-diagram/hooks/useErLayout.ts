import type { Edge, Node, OnNodesChange } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CachedLayout } from '../state/erSessionCache'
import { useDiagramTheme } from '../themes/useDiagramTheme'
import type { ErDirection, ErEdgeData, ErNodeData, ErPositions, ErViewOptions, SchemaGraph, XY } from '../types/er.types'
import { buildVisibleGraph } from '../utils/buildGraph'
import { edgeHandles, nodeHandles } from '../utils/handles'
import { layoutGraph, type LayoutResult } from '../utils/layoutGraph'

export type TableNodeType = Node<ErNodeData, 'table'>
export type RelationEdgeType = Edge<ErEdgeData, 'relation'>

interface Options {
  graph: SchemaGraph
  view: ErViewOptions
  expanded: ReadonlySet<string>
  focusTable?: string
  /** Posiciones guardadas; solo se aplican en la vista completa (sin foco) y con la dirección por defecto. */
  saved: ErPositions | null
  /** Distribuciones de esta pestaña ya calculadas (se reutilizan al volver a ella). */
  cache: Map<string, CachedLayout>
  /** Dirección para la que valen las posiciones guardadas. */
  manualDirection: ErDirection
}

/** Construye el subgrafo visible, lo distribuye con ELK y mantiene las posiciones al arrastrar. */
export function useErLayout({ graph, view, expanded, focusTable, saved, cache, manualDirection }: Options) {
  // Cada estilo puede añadir alto al final de las tablas (p. ej. la fila vacía de SQL Server): cambia la distribución.
  const { id: themeId, extraBottom } = useDiagramTheme()
  const visible = useMemo(() => buildVisibleGraph(graph, view, expanded, focusTable, extraBottom), [graph, view, expanded, focusTable, extraBottom])
  const [layout, setLayout] = useState<LayoutResult | null>(null)
  const [nodes, setNodes] = useState<TableNodeType[]>([])
  const [moved, setMoved] = useState<ReadonlySet<string>>(new Set())
  const [nonce, setNonce] = useState(0)
  /** Aumenta con cada layout terminado (para encuadrar la vista). */
  const [version, setVersion] = useState(0)
  /** Posiciones manuales vigentes: las guardadas al abrir y las que se arrastran después. */
  const savedRef = useRef(saved)
  // Incluye qué tablas se ven: en un diagrama guardado se pueden quitar y añadir.
  const tablesKey = useMemo(() => visible.nodes.map((n) => n.id).sort().join(','), [visible.nodes])
  const key = `${themeId}|${view.direction}|${view.mode}|${view.depth}|${focusTable ?? ''}|${[...expanded].sort().join(',')}|${tablesKey}`
  /** Clave de la distribución que hay ahora en pantalla. */
  const shownKey = useRef<string | null>(null)

  useEffect(() => {
    const hit = cache.get(key)
    if (hit) {
      // Ya calculada: al volver a la pestaña se restaura sin encuadrar (conserva zoom y posición);
      // si es un cambio de vista dentro de la pestaña, sí se encuadra.
      if (shownKey.current !== null) setVersion((v) => v + 1)
      shownKey.current = key
      setLayout(hit.result)
      setMoved(new Set(hit.moved))
      setNodes(hit.nodes)
      return
    }
    let cancelled = false
    void layoutGraph(visible, view.direction).then((result) => {
      if (cancelled) return
      shownKey.current = key
      const manual = !focusTable && view.direction === manualDirection ? savedRef.current : null
      const placed = new Set(Object.keys(manual ?? {}).filter((id) => result.positions[id]))
      setLayout(result)
      setVersion((v) => v + 1)
      setMoved(placed)
      setNodes(
        visible.nodes.map((n) => ({
          id: n.id,
          type: 'table',
          position: manual?.[n.id] ?? result.positions[n.id] ?? { x: 0, y: 0 },
          width: n.width,
          height: n.height,
          // Tamaño y puntos ya conocidos: React Flow no necesita montar cada tabla para medirla
          // (con cientos de tablas eso las dibujaba todas de golpe) y el encuadre cuenta también las no dibujadas.
          measured: { width: n.width, height: n.height },
          handles: nodeHandles(n.data, n.height),
          data: n.data,
        })),
      )
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, view.direction, focusTable, nonce])

  useEffect(() => {
    if (layout && shownKey.current) cache.set(shownKey.current, { result: layout, nodes, moved: [...moved] })
  }, [cache, layout, nodes, moved])

  const edges = useMemo<RelationEdgeType[]>(() => {
    const byId = new Map(visible.nodes.map((n) => [n.id, n]))
    const tables = new Map(graph.tables.map((t) => [t.id, t]))
    return visible.relations.map((relation) => {
      const h = edgeHandles(relation, byId.get(relation.toTable)!.data, byId.get(relation.fromTable)!.data, visible.reversed.has(relation.id))
      const stale = moved.has(relation.toTable) || moved.has(relation.fromTable)
      return {
        id: relation.id,
        type: 'relation',
        source: relation.toTable,
        target: relation.fromTable,
        sourceHandle: h.sourceHandle,
        targetHandle: h.targetHandle,
        data: {
          relation,
          points: stale ? undefined : layout?.routes[relation.id],
          exact: view.direction !== 'RIGHT',
          // Identificadora: la FK es parte de la PK de la hija (algunos estilos la dibujan distinta).
          identifying: relation.columns.every((pair) => tables.get(relation.fromTable)?.columns.find((c) => c.name === pair.from)?.isPrimaryKey),
        },
      }
    })
  }, [visible, layout, moved, view.direction, graph.tables])

  const onNodesChange = useCallback<OnNodesChange<TableNodeType>>((changes) => {
    setNodes((ns) => changes.applyTo(ns))
    const dragged = changes.getByType('position').filter((c) => c.dragging).map((c) => c.id)
    if (dragged.length) setMoved((m) => new Set([...m, ...dragged]))
  }, [])

  const positions = useCallback((): ErPositions => {
    const out: ErPositions = {}
    for (const n of nodes) out[n.id] = { x: Math.round(n.position.x), y: Math.round(n.position.y) } satisfies XY
    return out
  }, [nodes])

  const relayout = useCallback(() => {
    savedRef.current = null
    cache.clear()
    setNonce((n) => n + 1)
  }, [cache])

  const remember = useCallback((p: ErPositions) => {
    savedRef.current = p
  }, [])

  return { nodes, edges, onNodesChange, positions, remember, relayout, ready: layout !== null, version, visible }
}
