import ELK, { type ElkExtendedEdge, type ElkNode, type ElkPort } from 'elkjs/lib/elk-api'
import workerUrl from 'elkjs/lib/elk-worker.min.js?url'
import { ELK_CANDIDATES, ELK_LARGE_CANDIDATE, ELK_LARGE_FROM, ELK_OPTIONS, LAYOUT_BUDGET_MS, LAYOUT_CROSSING_COST, NODE_WIDTH } from '../constants/er.constants'
import type { ErDirection, ErPositions, ErRelation, XY } from '../types/er.types'
import type { VisibleGraph } from './buildGraph'
import { countCrossings } from './crossings'
import { edgeHandles, handleY } from './handles'

// En un Web Worker: el cálculo no congela la interfaz aunque el esquema sea grande.
const elk = new ELK({ workerUrl })

export interface LayoutResult {
  positions: ErPositions
  /** Ruta ortogonal de cada relación (coordenadas absolutas del lienzo). */
  routes: Record<string, XY[]>
  crossings: number
  /** Menor es mejor: longitud total de las líneas + coste de los cruces. */
  score: number
}

/** Las autorrelaciones se dibujan como lazo junto a la tabla: no participan en la distribución. */
const isSelf = (rel: ErRelation) => rel.fromTable === rel.toTable

const portId = (nodeId: string, handle: string) => `${nodeId}|${handle}`

/**
 * Puertos fijos en la fila de cada columna enlazada: la relación sale y entra exactamente por su columna.
 * Se calculan los de todas las tablas en una sola pasada por las relaciones (antes, una pasada por tabla).
 */
function portsByNode(graph: VisibleGraph): Map<string, Map<string, ElkPort>> {
  const out = new Map<string, Map<string, ElkPort>>(graph.nodes.map((n) => [n.id, new Map()]))
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  for (const rel of graph.relations) {
    if (isSelf(rel)) continue
    const parent = byId.get(rel.toTable)
    const child = byId.get(rel.fromTable)
    if (!parent || !child) continue
    const h = edgeHandles(rel, parent.data, child.data, graph.reversed.has(rel.id))
    // Normal: el padre sale por la derecha (EAST) y la hija recibe por la izquierda (WEST). En un ciclo, al revés.
    out.get(parent.id)!.set(h.sourceHandle, {
      id: portId(parent.id, h.sourceHandle), x: h.flip ? 0 : NODE_WIDTH, y: handleY(parent.data, h.srcColumn), width: 0, height: 0,
      layoutOptions: { 'elk.port.side': h.flip ? 'WEST' : 'EAST' },
    })
    out.get(child.id)!.set(h.targetHandle, {
      id: portId(child.id, h.targetHandle), x: h.flip ? NODE_WIDTH : 0, y: handleY(child.data, h.tgtColumn), width: 0, height: 0,
      layoutOptions: { 'elk.port.side': h.flip ? 'EAST' : 'WEST' },
    })
  }
  return out
}

/**
 * Vista vertical: un puerto por relación, abajo en el padre y arriba en la hija (al revés si cierra un ciclo).
 * ELK los reparte a lo largo del borde, así cada línea baja recta y ninguna se amontona en el centro.
 */
function verticalPorts(graph: VisibleGraph): Map<string, ElkPort[]> {
  const out = new Map<string, ElkPort[]>(graph.nodes.map((n) => [n.id, []]))
  for (const rel of graph.relations) {
    if (isSelf(rel)) continue
    const flip = graph.reversed.has(rel.id)
    out.get(rel.toTable)?.push({ id: portId(rel.toTable, `${rel.id}:s`), layoutOptions: { 'elk.port.side': flip ? 'NORTH' : 'SOUTH' } })
    out.get(rel.fromTable)?.push({ id: portId(rel.fromTable, `${rel.id}:t`), layoutOptions: { 'elk.port.side': flip ? 'SOUTH' : 'NORTH' } })
  }
  return out
}

export function toElk(graph: VisibleGraph, direction: ErDirection, extra: Record<string, string>): ElkNode {
  const withPorts = direction === 'RIGHT'
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const fixed = withPorts ? portsByNode(graph) : null
  const sided = withPorts ? null : verticalPorts(graph)
  const children: ElkNode[] = graph.nodes.map((n) => ({
    id: n.id,
    width: n.width,
    height: n.height,
    ...(fixed
      ? { ports: [...fixed.get(n.id)!.values()], layoutOptions: { 'elk.portConstraints': 'FIXED_POS' } }
      : { ports: sided!.get(n.id), layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' } }),
  }))
  const edges: ElkExtendedEdge[] = graph.relations.filter((r) => !isSelf(r)).map((rel) => {
    if (!withPorts) {
      const parent = portId(rel.toTable, `${rel.id}:s`)
      const child = portId(rel.fromTable, `${rel.id}:t`)
      return graph.reversed.has(rel.id) ? { id: rel.id, sources: [child], targets: [parent] } : { id: rel.id, sources: [parent], targets: [child] }
    }
    const h = edgeHandles(rel, byId.get(rel.toTable)!.data, byId.get(rel.fromTable)!.data, graph.reversed.has(rel.id))
    const parent = portId(rel.toTable, h.sourceHandle)
    const child = portId(rel.fromTable, h.targetHandle)
    // Para ELK la relación inversa va de la hija al padre: así el padre queda a la derecha sin rodeos.
    return h.flip ? { id: rel.id, sources: [child], targets: [parent] } : { id: rel.id, sources: [parent], targets: [child] }
  })
  return { id: 'root', layoutOptions: { ...ELK_OPTIONS, ...extra, 'elk.direction': direction }, children, edges }
}

/** score = false: no se compara con otras distribuciones y no hace falta contar cruces (con cientos de tablas es caro). */
function readResult(result: ElkNode, reversed: ReadonlySet<string>, score = true): LayoutResult {
  const positions: ErPositions = {}
  for (const c of result.children ?? []) positions[c.id] = { x: c.x ?? 0, y: c.y ?? 0 }
  const routes: Record<string, XY[]> = {}
  for (const e of result.edges ?? []) {
    const s = e.sections?.[0]
    if (!s) continue
    const pts = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint]
    // Las rutas siempre se guardan de padre a hija (origen → destino de la arista en pantalla).
    routes[e.id] = reversed.has(e.id) ? pts.reverse() : pts
  }
  const all = Object.values(routes)
  const crossings = score ? countCrossings(all) : 0
  let length = 0
  for (const r of all) for (let i = 0; i < r.length - 1; i++) length += Math.abs(r[i + 1].x - r[i].x) + Math.abs(r[i + 1].y - r[i].y)
  return { positions, routes, crossings, score: length + crossings * LAYOUT_CROSSING_COST }
}

/** Cálculos en curso por grafo y dirección: si se pide el mismo otra vez (p. ej. al remontar), se reutiliza. */
const pending = new WeakMap<VisibleGraph, Map<ErDirection, Promise<LayoutResult>>>()

/**
 * Distribuye las tablas por capas y calcula rutas ortogonales. Prueba varias estrategias
 * (dentro de un tiempo límite) y se queda con la de mejor puntuación: líneas cortas y pocos cruces.
 * Con muchas tablas usa directamente una estrategia rápida (ver ELK_LARGE_FROM).
 */
export function layoutGraph(graph: VisibleGraph, direction: ErDirection): Promise<LayoutResult> {
  const byDirection = pending.get(graph) ?? new Map<ErDirection, Promise<LayoutResult>>()
  pending.set(graph, byDirection)
  let job = byDirection.get(direction)
  if (!job) {
    job = run(graph, direction)
    byDirection.set(direction, job)
  }
  return job
}

async function run(graph: VisibleGraph, direction: ErDirection): Promise<LayoutResult> {
  if (graph.nodes.length >= ELK_LARGE_FROM) return readResult(await elk.layout(toElk(graph, direction, ELK_LARGE_CANDIDATE)), graph.reversed, false)
  const start = performance.now()
  let best: LayoutResult | null = null
  for (const candidate of ELK_CANDIDATES) {
    const r = readResult(await elk.layout(toElk(graph, direction, candidate)), graph.reversed)
    if (!best || r.score < best.score) best = r
    if (performance.now() - start > LAYOUT_BUDGET_MS) break
  }
  return best!
}
