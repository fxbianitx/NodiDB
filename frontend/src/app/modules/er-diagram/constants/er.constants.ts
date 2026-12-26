import type { ErTone, ErViewOptions } from '../types/er.types'

/** Medidas de una tabla en el lienzo (deben coincidir con TableNode). */
export const NODE_WIDTH = 248
export const HEADER_HEIGHT = 32
export const ROW_HEIGHT = 22
export const NODE_PADDING_BOTTOM = 6
export const MORE_ROW_HEIGHT = 22

/** Zoom mínimo del lienzo (más lejos no se distingue nada y se montarían demasiadas tablas a la vez). */
export const ER_MIN_ZOOM = 0.1

/** Por debajo de este zoom las tablas se dibujan simplificadas (solo marco y nombre: las columnas ya no se leen). */
export const ER_LITE_ZOOM = 0.4

/** Más columnas que esto se pliegan en "+N más". */
export const MAX_VISIBLE_COLUMNS = 12

export const DEFAULT_VIEW: ErViewOptions = { direction: 'RIGHT', mode: 'all', depth: 1 }

/** Opciones de ELK: capas + minimización de cruces + aristas ortogonales y compactas. */
export const ELK_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.thoroughness': '20',
  'elk.layered.considerModelOrder.strategy': 'NONE',
  'elk.spacing.nodeNode': '40',
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
  'elk.spacing.edgeNode': '20',
  'elk.spacing.edgeEdge': '12',
  'elk.layered.spacing.edgeNodeBetweenLayers': '20',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
  'elk.separateConnectedComponents': 'true',
  'elk.spacing.componentComponent': '60',
  'elk.padding': '[top=24,left=24,bottom=24,right=24]',
}

/**
 * Variantes que se prueban hasta agotar el tiempo; gana la de mejor puntuación (ver LAYOUT_CROSSING_COST).
 * Capas por NETWORK_SIMPLEX: minimiza la longitud total de las líneas, así cada tabla queda junto a sus
 * relacionadas (p. ej. `becas` junto a `estudiante_becas`) en vez de amontonar las tablas sin padre a la izquierda.
 * Medido con los esquemas de prueba: diagramas un 25–50 % más estrechos y líneas casi a la mitad de largas.
 */
export const ELK_CANDIDATES: Record<string, string>[] = [1, 2, 3].flatMap((seed) =>
  ['NETWORK_SIMPLEX', 'LINEAR_SEGMENTS', 'BRANDES_KOEPF'].map((placement) => ({
    'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
    'elk.layered.nodePlacement.strategy': placement,
    'elk.randomSeed': String(seed),
  })),
)

/**
 * Desde cuántas tablas se usa una sola estrategia rápida en lugar de probar varias.
 * Medido con un esquema real de 424 tablas y 780 FKs: la colocación NETWORK_SIMPLEX tardaba 10,8 s;
 * BRANDES_KOEPF con thoroughness 1, 0,5 s (los mismos cruces, el diagrama algo más alto).
 */
export const ELK_LARGE_FROM = 150

export const ELK_LARGE_CANDIDATE: Record<string, string> = {
  'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.thoroughness': '1',
  'elk.randomSeed': '1',
}

/**
 * Puntuación = longitud total de las líneas (px) + este coste por cada cruce.
 * Un cruce "vale" lo mismo que 500 px de línea: se evitan cruces, pero no a costa de rodeos enormes.
 */
export const LAYOUT_CROSSING_COST = 500

/** Tiempo máximo buscando la mejor distribución (siempre se calcula al menos una). */
export const LAYOUT_BUDGET_MS = 700

/**
 * Color de cada tono de resaltado. Padre/hija salen de variables CSS del tema (--er-parent, --er-child):
 * para personalizarlos basta con cambiar esas variables desde Ajustes, sin tocar el diagrama.
 */
export const ER_TONE_COLORS: Record<ErTone, string> = {
  normal: 'var(--er-line)',
  focus: 'var(--er-focus)',
  parent: 'var(--er-parent)',
  child: 'var(--er-child)',
}

export const LAYOUT_STORAGE_PREFIX = 'nodidb.er-layout'
export const SAVED_DIAGRAMS_STORAGE_KEY = 'nodidb.saved-diagrams'
