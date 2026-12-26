import type { TableKind } from '@/app/modules/explorer'

/** Esquema a dibujar: identifica la pestaña del diagrama. */
export interface ErTarget {
  connectionId: string
  database: string
  schema: string
  /** Si existe, el diagrama empieza enfocado en esta tabla y sus vecinas. */
  focusTable?: string
  /** Diagrama guardado que se abre en la pestaña (si no, es el diagrama del esquema completo). */
  diagramId?: string
}

export interface ErColumn {
  name: string
  dataType: string
  nullable: boolean
  isPrimaryKey: boolean
  isForeignKey: boolean
}

export interface ErTable {
  /** "schema.tabla" */
  id: string
  schema: string
  name: string
  kind: TableKind
  estimatedRows: number
  columns: ErColumn[]
}

/** Relación FK: from = tabla hija (columna FK), to = tabla padre (columna referenciada). */
export interface ErRelation {
  id: string
  constraintName: string
  fromTable: string
  /** Primera columna de la clave foránea: por ella entra la línea. */
  fromColumn: string
  toTable: string
  toColumn: string
  /** Todas las columnas de la clave, en orden (una sola, salvo en las compuestas). */
  columns: { from: string; to: string }[]
  /** La FK admite NULL (relación opcional). */
  nullable: boolean
  /** Las columnas FK son únicas juntas (UNIQUE o PK): relación 1 a 1. */
  unique: boolean
}

/** Respuesta del comando get_schema_relations. */
export interface SchemaGraph {
  tables: ErTable[]
  relations: ErRelation[]
}

export type ErDirection = 'RIGHT' | 'DOWN'
export type ErDisplayMode = 'all' | 'keys' | 'tables'
/** 0 = sin límite (todas las tablas alcanzables). */
export type ErDepth = 1 | 2 | 0

export interface ErViewOptions {
  direction: ErDirection
  mode: ErDisplayMode
  depth: ErDepth
}

export interface XY {
  x: number
  y: number
}

/** Posiciones guardadas por el usuario (tableId → posición). */
export type ErPositions = Record<string, XY>

/** Tabla tal como se dibuja: columnas visibles según el modo y si está ampliada. */
export interface ErNodeData extends Record<string, unknown> {
  table: ErTable
  columns: ErColumn[]
  hiddenCount: number
  /** Está ampliada y se puede volver a plegar. */
  canCollapse: boolean
  /** Columnas que tienen relación dibujada (para los puntos de conexión). */
  linkedColumns: string[]
  direction: ErDirection
  mode: ErDisplayMode
}

export interface ErEdgeData extends Record<string, unknown> {
  relation: ErRelation
  /** Ruta ortogonal calculada por el layout; se descarta si se mueve una de las tablas. */
  points?: XY[]
  /** Vista vertical: la ruta ya empieza y acaba en el borde exacto (puertos de ELK), no se ajusta a los puntos. */
  exact?: boolean
  /** La FK forma parte de la PK de la tabla hija (relación identificadora). */
  identifying?: boolean
}

/**
 * Tono de una tabla o relación respecto a la tabla enfocada (ratón o selección):
 * parent = tabla a la que apunta (padre), child = tabla que la referencia (hija).
 * Lo que no está resaltado sigue en 'normal' y lo atenúa el CSS del lienzo (.er-node / .er-edge).
 */
export type ErTone = 'normal' | 'focus' | 'parent' | 'child'

/** Zoom y desplazamiento del lienzo. */
export interface ErViewport {
  x: number
  y: number
  zoom: number
}

/** Diagrama guardado por el usuario: un esquema (o parte de él) con su distribución. */
export interface SavedDiagram {
  id: string
  name: string
  connectionId: string
  database: string
  schema: string
  /** Tablas incluidas ("schema.tabla"). */
  tables: string[]
  positions: ErPositions
  view: ErViewOptions
  viewport?: ErViewport
  createdAt: string
  updatedAt: string
}

export type SavedDiagramDraft = Omit<SavedDiagram, 'id' | 'createdAt' | 'updatedAt'>
