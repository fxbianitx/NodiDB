import { Panel } from '@xyflow/react'
import { useRef } from 'react'
import { useStore } from 'zustand'
import { useErDiagram, type ErDiagramHandlers } from '../hooks/useErDiagram'
import { ErHighlightContext } from '../state/erHighlightStore'
import type { ErPositions, ErTarget, SavedDiagram, SchemaGraph } from '../types/er.types'
import DiagramFileActions from './DiagramFileActions'
import { useSavedDiagramsStore } from '../state/savedDiagramsStore'
import { ErActionsContext } from './ErActionsContext'
import ErCanvas from './ErCanvas'
import ErLegend from './ErLegend'
import ErToolbar from './ErToolbar'
import TableDetailPanel from './TableDetailPanel'

interface Props extends ErDiagramHandlers {
  target: ErTarget
  graph: SchemaGraph
  saved: ErPositions | null
  diagram: SavedDiagram | null
  onReload: () => void
}

/** Diagrama ER listo para usar: barra de herramientas, lienzo, leyenda y detalle de la tabla seleccionada. */
export default function ErDiagram({ target, graph, saved, diagram, onReload, ...handlers }: Props) {
  const d = useErDiagram({ target, graph, saved, diagram, ...handlers })
  const selectedId = useStore(d.store, (s) => s.selectedTable)
  const selected = graph.tables.find((t) => t.id === selectedId)
  const canvasRef = useRef<HTMLDivElement>(null)
  // Nombre vigente (puede renombrarse desde Guardados con la pestaña abierta).
  const savedName = useSavedDiagramsStore((s) => s.diagrams.find((x) => x.id === diagram?.id)?.name) ?? diagram?.name

  return (
    <ErHighlightContext.Provider value={d.store}>
      <ErActionsContext.Provider value={d.actions}>
        <div className="flex h-full min-h-0 flex-col bg-bg">
          <ErToolbar
            tableCount={d.layout.visible.nodes.length}
            relationCount={d.layout.visible.relations.length}
            tableNames={graph.tables.map((t) => t.name)}
            focusTable={d.focusTable}
            view={d.view}
            legendOpen={d.legendOpen}
            onViewChange={d.setView}
            onSearch={d.search}
            onShowAll={d.showAll}
            onZoom={d.zoom}
            onRelayout={d.relayout}
            onReload={onReload}
            onToggleLegend={d.toggleLegend}
            fileActions={
              <DiagramFileActions
                clearHighlight={() => {
                  d.store.getState().setHoveredTable(null)
                  d.store.getState().setHoveredEdge(null)
                }}
                savedName={savedName}
                defaultName={d.focusTable ? `${target.schema} · ${d.focusTable}` : target.schema}
                graph={{ tables: d.layout.visible.nodes.map((n) => n.data.table), relations: d.layout.visible.relations }}
                missing={d.doc.missing}
                getCanvas={() => canvasRef.current?.querySelector<HTMLElement>('.er-canvas') ?? null}
                getNodes={() => d.layout.nodes}
                onSaveAs={d.saveAs}
              />
            }
          />
          <div className="flex min-h-0 flex-1">
            <div ref={canvasRef} className="relative min-w-0 flex-1">
              <ErCanvas
                nodes={d.layout.nodes}
                edges={d.layout.edges}
                store={d.store}
                onNodesChange={d.layout.onNodesChange}
                onDragStop={d.onDragStop}
                onOpen={(id) => d.actions.openTable(id, 'data')}
                viewport={d.viewport}
                onViewportChange={d.onViewportChange}
              />
              {d.legendOpen && (
                <Panel position="bottom-left" className="!m-3">
                  <ErLegend onCustomize={handlers.onOpenSettings} />
                </Panel>
              )}
            </div>
            {selected && (
              <TableDetailPanel
                table={selected}
                relations={graph.relations}
                onClose={() => d.store.getState().setSelectedTable(null)}
                onSelectTable={d.center}
                onOpenData={() => d.actions.openTable(selected.id, 'data')}
                onNewSelect={() => d.actions.newSelect(selected.id)}
                onOpenStructure={() => d.actions.openTable(selected.id, 'structure')}
                onFocus={() => d.actions.focusOn(selected.id)}
              />
            )}
          </div>
        </div>
      </ErActionsContext.Provider>
    </ErHighlightContext.Provider>
  )
}
