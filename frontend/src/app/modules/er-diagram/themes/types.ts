import type { ComponentType } from 'react'
import type { ErNotation } from '@/app/modules/settings'
import type { ErColumn, ErRelation, ErTable, ErTone } from '../types/er.types'

/** Lo que recibe la tabla de cualquier estilo (TableNode resuelve estado, menú y medidas). */
export interface ThemedTableProps {
  table: ErTable
  columns: ErColumn[]
  hiddenCount: number
  canCollapse: boolean
  linkedColumns: string[]
  /** Dirección horizontal: las líneas entran y salen por los lados, a la altura de cada columna. */
  across: boolean
  selected: boolean
  tone: ErTone
  onToggle: () => void
}

/** Datos de una relación para decidir cómo dibujarla. */
export interface EdgeStyleInput {
  relation: ErRelation
  /** La FK forma parte de la PK de la tabla hija (relación identificadora). */
  identifying: boolean
  tone: ErTone
  notation: ErNotation
}

export interface EdgeLook {
  /** Ids de los marcadores SVG de cada extremo: start = tabla padre, end = tabla hija. */
  start: string
  end: string
  dashed: boolean
  width: number
  /** El trazo de la línea lo pone Underlay; la línea base solo lleva las puntas y recibe el ratón. */
  hideStroke?: boolean
}

/**
 * Un estilo de diagrama: cómo se dibujan tablas, relaciones y lienzo.
 * Para añadir uno: carpeta en themes/<id> con su definición y registrarla en registry.ts
 * (y su ficha y miniatura en el módulo settings).
 */
export interface DiagramTheme {
  /** Clase del lienzo con las variables CSS del estilo (src/styles/er-imitations.css). */
  canvasClass?: string
  /** El lienzo es siempre claro (las herramientas que se imitan no tienen tema oscuro). */
  forceLight?: boolean
  background: 'dots' | 'grid' | 'none'
  /** Alto extra al final de cada tabla con columnas (debe coincidir con lo que dibuja Table). */
  extraBottom: number
  /** Radio de las esquinas de las líneas. */
  cornerRadius: number
  Table: ComponentType<ThemedTableProps>
  /** <marker> SVG del estilo (uno por tono). */
  Markers: ComponentType
  edge: (input: EdgeStyleInput) => EdgeLook
  /** Trazo propio bajo la línea (p. ej. el "tubo" de SQL Server). */
  Underlay?: ComponentType<{ path: string; tone: ErTone }>
  /** Entradas de la leyenda. */
  Legend: ComponentType
}
