import { Position, type NodeHandle } from '@xyflow/react'
import { HEADER_HEIGHT, NODE_WIDTH, ROW_HEIGHT } from '../constants/er.constants'
import type { ErNodeData, ErRelation } from '../types/er.types'
import { columnRow } from './buildGraph'

/**
 * Las relaciones van de la tabla padre (columna referenciada) a la hija (columna FK):
 * así las tablas "principales" quedan a la izquierda (o arriba) y las flechas fluyen en un solo sentido.
 * Cada columna tiene un punto de salida ("src", lado derecho) y otro de entrada ("tgt", lado izquierdo);
 * si la columna no se ve, se usa el punto de la cabecera de la tabla.
 */
export const TABLE_HANDLE = '__table'

/**
 * src/tgt: salida por la derecha y entrada por la izquierda (lo normal).
 * src-l/tgt-r: al revés, para las relaciones que cierran un ciclo (el padre queda a la derecha de la hija).
 */
export type HandleEnd = 'src' | 'tgt' | 'src-l' | 'tgt-r'

export const handleId = (column: string, end: HandleEnd) => `${column}:${end}`

export function edgeHandles(rel: ErRelation, parent: ErNodeData, child: ErNodeData, reversed = false) {
  const across = parent.direction === 'RIGHT'
  const flip = across && reversed
  const src = across && columnRow(parent, rel.toColumn) >= 0 ? rel.toColumn : TABLE_HANDLE
  const tgt = across && columnRow(child, rel.fromColumn) >= 0 ? rel.fromColumn : TABLE_HANDLE
  return {
    sourceHandle: handleId(src, flip ? 'src-l' : 'src'),
    targetHandle: handleId(tgt, flip ? 'tgt-r' : 'tgt'),
    srcColumn: src,
    tgtColumn: tgt,
    flip,
  }
}

/** Centro vertical (relativo a la tabla) del punto de una columna o de la cabecera. */
export function handleY(data: ErNodeData, column: string): number {
  const row = column === TABLE_HANDLE ? -1 : columnRow(data, column)
  return row < 0 ? HEADER_HEIGHT / 2 : HEADER_HEIGHT + row * ROW_HEIGHT + ROW_HEIGHT / 2
}

/** Borde de la tabla (1 px): los puntos quedan justo dentro de él. Medido igual en los tres estilos. */
const BORDER = 1
/** Las filas empiezan 2 px más abajo que en handleY (borde de la tabla y de la cabecera). */
const ROW_OFFSET = 2

/** Punto de 1×1 px centrado en (cx, cy), como lo mide React Flow. */
const dot = (id: string, type: NodeHandle['type'], position: Position, cx: number, cy: number): NodeHandle => ({
  id, type, position, x: cx - 0.5, y: cy - 0.5, width: 1, height: 1,
})

/**
 * Puntos de conexión de una tabla calculados de antemano (los mismos que dibuja Ends).
 * Sin ellos React Flow monta todas las tablas una vez para medirlos: con cientos de tablas
 * son decenas de miles de elementos de golpe y la vista se bloquea (o la app se cierra).
 */
export function nodeHandles(data: ErNodeData, height: number): NodeHandle[] {
  if (data.direction !== 'RIGHT') {
    const cx = NODE_WIDTH / 2
    return [dot(handleId(TABLE_HANDLE, 'tgt'), 'target', Position.Top, cx, BORDER), dot(handleId(TABLE_HANDLE, 'src'), 'source', Position.Bottom, cx, height - BORDER)]
  }
  const rows: [string, number][] = [[TABLE_HANDLE, (HEADER_HEIGHT + BORDER) / 2]]
  for (const column of data.linkedColumns) rows.push([column, handleY(data, column) + ROW_OFFSET])
  return rows.flatMap(([column, cy]) => [
    dot(handleId(column, 'tgt'), 'target', Position.Left, BORDER, cy),
    dot(handleId(column, 'src'), 'source', Position.Right, NODE_WIDTH - BORDER, cy),
    dot(handleId(column, 'src-l'), 'source', Position.Left, BORDER, cy),
    dot(handleId(column, 'tgt-r'), 'target', Position.Right, NODE_WIDTH - BORDER, cy),
  ])
}
