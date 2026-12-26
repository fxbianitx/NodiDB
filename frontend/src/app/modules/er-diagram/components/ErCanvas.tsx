import { Background, BackgroundVariant, MiniMap, ReactFlow, ViewportPortal, type EdgeTypes, type Node, type NodeTypes, type OnNodesChange, type Viewport } from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { StoreApi } from 'zustand'
import { useTheme } from '@/app/context/theme/useTheme'
import { DEFAULT_THEME } from '@/app/context/theme/themes.registry'
import { useDiagramSettings } from '@/app/modules/settings'
import { cn } from '@/app/utils/cn'
import type { RelationEdgeType, TableNodeType } from '../hooks/useErLayout'
import { highlightMode, type ErHighlightState } from '../state/erHighlightStore'
import { ELK_LARGE_FROM, ER_LITE_ZOOM, ER_MIN_ZOOM } from '../constants/er.constants'
import { useMovingFlag } from '../hooks/useMovingFlag'
import { createHoverIntent } from '../utils/hoverIntent'
import { useErRenderAll } from '../state/erRenderAllStore'
import { useDiagramTheme } from '../themes/useDiagramTheme'
import { MINIMAP_HEIGHT, MINIMAP_WIDTH, miniMapMinSize, miniMapTable } from './MiniMapTable'
import RelationEdge from './RelationEdge'
import TableNode from './TableNode'
import { txt } from '../i18n'

const nodeTypes: NodeTypes = { table: TableNode }
/** A partir de cuántas tablas se dibujan solo las visibles (por debajo no compensa: el pan sería menos fluido). */
const RENDER_VISIBLE_FROM = 60
const edgeTypes: EdgeTypes = { relation: RelationEdge }
const NO_EDGES: RelationEdgeType[] = []

interface Props {
  nodes: TableNodeType[]
  edges: RelationEdgeType[]
  store: StoreApi<ErHighlightState>
  onNodesChange: OnNodesChange<TableNodeType>
  onDragStop: (moved: Node[]) => void
  onOpen: (tableId: string) => void
  /** Zoom y posición iniciales (al volver a la pestaña). */
  viewport?: Viewport
  onViewportChange: (vp: Viewport) => void
}

/** Lienzo del diagrama: pan, zoom, arrastre, resaltado al pasar el ratón y minimapa. */
export default function ErCanvas({ nodes, edges, store, onNodesChange, onDragStop, onOpen, viewport, onViewportChange }: Props) {
  const s = () => store.getState()
  // React Flow necesita saber si es claro u oscuro: si no, sigue al sistema y el lienzo sale negro en el tema claro.
  const { resolved } = useTheme()
  const { parentColor, childColor } = useDiagramSettings()
  // El estilo pone su clase de variables, el fondo y los marcadores de las líneas.
  const theme = useDiagramTheme()
  const { Markers } = theme
  const renderAll = useErRenderAll((st) => st.all)
  // Los colores personalizados van en línea: el data-theme del lienzo forzado a claro redefine las variables.
  const custom = { ...(parentColor && { '--er-parent': parentColor }), ...(childColor && { '--er-child': childColor }) }
  // El atenuado de lo no resaltado va por un atributo del lienzo (CSS), sin volver a pintar el componente.
  const canvasRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const apply = (st: ErHighlightState) => {
      const mode = highlightMode(st)
      if (mode) canvasRef.current?.setAttribute('data-er-active', mode)
      else canvasRef.current?.removeAttribute('data-er-active')
    }
    apply(store.getState())
    return store.subscribe(apply)
  }, [store])
  // Esquema grande y zoom lejano: mientras se desplaza la vista no se dibujan las líneas (vuelven al parar).
  // Cada paso cruza medio diagrama y repintar cientos de líneas largas en cada uno saturaba la vista.
  const { moving, ping } = useMovingFlag(200)
  // Resaltar al pasar el ratón solo si se detiene: cruzar el diagrama no lo hace parpadear.
  const hover = useMemo(() => createHoverIntent((h) => store.setState({ hoveredTable: h.table, hoveredEdge: h.edge })), [store])
  useEffect(() => hover.dispose, [hover])
  // Con un botón pulsado (arrastrando el lienzo o una tabla) no se resalta lo que pasa por debajo.
  const idle = (e: { buttons: number }) => e.buttons === 0
  const large = nodes.length >= ELK_LARGE_FROM
  const miniMin = miniMapMinSize(nodes)
  const MiniNode = useMemo(() => miniMapTable(miniMin), [miniMin])
  // Zoom con el que se abre (al volver a la pestaña): decide si se empieza con las tablas simplificadas.
  useEffect(() => {
    if (viewport) store.getState().setLite(viewport.zoom < ER_LITE_ZOOM)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])
  return (
    <div ref={canvasRef} data-er-large={large || undefined} className={cn('er-canvas relative h-full w-full bg-[var(--er-canvas)]', theme.canvasClass)}>
      <ReactFlow<TableNodeType, RelationEdgeType>
        nodes={nodes}
        edges={moving ? NO_EDGES : edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={(_, __, moved) => onDragStop(moved)}
        onNodeMouseEnter={(e, n) => idle(e) && hover.enter({ table: n.id, edge: null })}
        onNodeMouseLeave={hover.leave}
        onEdgeMouseEnter={(e, edge) => idle(e) && hover.enter({ table: null, edge: edge.id })}
        onEdgeMouseLeave={hover.leave}
        onNodeClick={(_, n) => s().setSelectedTable(n.id)}
        onNodeDoubleClick={(_, n) => onOpen(n.id)}
        onPaneClick={() => s().setSelectedTable(null)}
        nodesConnectable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        defaultViewport={viewport}
        onMove={(_, vp) => {
          const lite = vp.zoom < ER_LITE_ZOOM
          s().setLite(lite)
          if (large && lite) ping()
        }}
        onMoveEnd={(_, vp) => onViewportChange(vp)}
        onlyRenderVisibleElements={nodes.length >= RENDER_VISIBLE_FROM && !renderAll}
        minZoom={ER_MIN_ZOOM}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        className={cn(theme.forceLight ? 'light' : resolved, theme.canvasClass)}
        data-theme={theme.forceLight ? DEFAULT_THEME.light : undefined}
        style={{ '--xy-background-color': 'transparent', ...custom } as CSSProperties}
      >
        {/* Dentro del viewport: así las puntas de las líneas también salen al exportar la imagen. */}
        <ViewportPortal>
          <Markers />
        </ViewportPortal>
        {theme.background === 'dots' && <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="var(--er-dots)" />}
        {theme.background === 'grid' && <Background variant={BackgroundVariant.Lines} gap={20} lineWidth={1} color="var(--er-dots)" />}
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeComponent={MiniNode}
          nodeColor="var(--er-line)"
          bgColor="var(--er-node-bg)"
          maskColor="color-mix(in srgb, var(--er-canvas) 65%, transparent)"
          style={{ width: MINIMAP_WIDTH, height: MINIMAP_HEIGHT }}
          className="!rounded-md !border !border-border"
          ariaLabel={txt.erCanvas.minimap}
        />
      </ReactFlow>
    </div>
  )
}
