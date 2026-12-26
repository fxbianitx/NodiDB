import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Position, type EdgeProps } from '@xyflow/react'
import { memo } from 'react'
import { useDiagramSettings } from '@/app/modules/settings'
import type { RelationEdgeType } from '../hooks/useErLayout'
import { ER_TONE_COLORS, HEADER_HEIGHT, NODE_WIDTH, ROW_HEIGHT } from '../constants/er.constants'
import { edgeTone, useErHighlight } from '../state/erHighlightStore'
import { cardinalityLabel, describeRelation, relationColumns, shortName } from '../utils/describe'
import { midpoint, roundedPath, selfLoopRoute, snapRoute } from '../utils/edgePath'
import { useDiagramTheme } from '../themes/useDiagramTheme'
import { useLocale } from '@/app/i18n'

function RelationEdge({ id, data, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }: EdgeProps<RelationEdgeType>) {
  useLocale()
  const relation = data!.relation
  const tone = useErHighlight((s) => edgeTone(s, relation))
  const hovered = useErHighlight((s) => s.hoveredEdge === id)
  const { notation, edgeInfo } = useDiagramSettings()
  const theme = useDiagramTheme()
  const radius = theme.cornerRadius
  const showLabel = hovered && edgeInfo !== 'off'

  let path: string
  let label: { x: number; y: number }
  const self = relation.fromTable === relation.toTable
  if (self && sourcePosition === Position.Right) {
    const pts = selfLoopRoute({ x: sourceX, y: sourceY }, targetY)
    path = roundedPath(pts, radius)
    label = midpoint(pts)
  } else if (self) {
    // Vertical: los puntos están abajo y arriba en el centro; el lazo va por el lado derecho de la tabla.
    const right = sourceX + NODE_WIDTH / 2
    const pts = selfLoopRoute({ x: right, y: targetY + HEADER_HEIGHT / 2 }, sourceY - ROW_HEIGHT / 2)
    path = roundedPath(pts, radius)
    label = midpoint(pts)
  } else if (data?.points) {
    const pts = data.exact ? data.points : snapRoute(data.points, { x: sourceX, y: sourceY }, { x: targetX, y: targetY })
    path = roundedPath(pts, radius)
    label = midpoint(pts)
  } else {
    const [p, x, y] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 6, offset: 16 })
    path = p
    label = { x, y }
  }

  // El estilo decide puntas, trazo y si dibuja algo propio debajo (p. ej. el tubo de SQL Server).
  const look = theme.edge({ relation, identifying: Boolean(data?.identifying), tone, notation })
  const { Underlay } = theme
  return (
    // data-lit: no se atenúa cuando hay algo resaltado (ver .er-edge en vendors.css).
    <g className="er-edge" data-lit={tone !== 'normal' || undefined}>
      {Underlay && <Underlay path={path} tone={tone} />}
      <BaseEdge
        id={id}
        path={path}
        markerStart={`url(#${look.start})`}
        markerEnd={`url(#${look.end})`}
        interactionWidth={14}
        style={{
          stroke: look.hideStroke ? 'transparent' : ER_TONE_COLORS[tone],
          strokeWidth: look.width,
          strokeDasharray: look.dashed ? '5 4' : undefined,
        }}
      />
      {showLabel && (
        <EdgeLabelRenderer>
          <div
            className="pointer-events-none absolute z-10 max-w-72 rounded border border-border bg-panel px-2 py-1.5 text-[11px] shadow-sm"
            style={{ transform: `translate(-50%, -120%) translate(${label.x}px, ${label.y}px)` }}
          >
            <p className="font-mono text-text">
              {shortName(relation.fromTable)}.{relationColumns(relation, 'from')} → {shortName(relation.toTable)}.{relationColumns(relation, 'to')}
            </p>
            <p className="mt-0.5 font-medium text-text">{cardinalityLabel(relation)}</p>
            {edgeInfo === 'full' && <p className="mt-0.5 text-muted">{describeRelation(relation)}</p>}
            <p className="mt-0.5 font-mono text-faint">{relation.constraintName}</p>
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  )
}

export default memo(RelationEdge)
