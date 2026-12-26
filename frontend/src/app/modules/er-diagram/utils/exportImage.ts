import { getNodesBounds, type Node } from '@xyflow/react'
import { getFontEmbedCSS } from 'html-to-image'
import { withAllRendered } from '../state/erRenderAllStore'
import { latinFontCSS, pngScale } from './imageStyles'
import { snapshotSvg } from './snapshot'
import { txt } from '../i18n'

export type ImageFormat = 'png' | 'svg'
export type ImageBackground = 'theme' | 'transparent'

export interface DiagramImage {
  blob: Blob
  /** Escala del PNG respecto al diagrama a tamaño real (2 = nítido; menos de 1 = reducido porque no cabía). */
  scale: number
}

const PADDING = 32

/**
 * Imagen del diagrama completo (no solo lo visible): se dibuja el lienzo a escala 1
 * encuadrado en el rectángulo que ocupan todas las tablas.
 */
export function diagramImage(
  canvas: HTMLElement,
  nodes: Node[],
  format: ImageFormat,
  background: ImageBackground,
  onProgress?: (done: number) => void,
): Promise<DiagramImage> {
  // Con muchas tablas el lienzo solo dibuja las visibles: para la imagen se dibujan todas.
  return withAllRendered(() => render(canvas, nodes, format, background, onProgress))
}

async function render(canvas: HTMLElement, nodes: Node[], format: ImageFormat, background: ImageBackground, onProgress?: (done: number) => void): Promise<DiagramImage> {
  const viewport = canvas.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport || nodes.length === 0) throw new Error(txt.exportImage.theresNothingToExport)
  const b = getNodesBounds(nodes)
  const width = Math.ceil(b.width + PADDING * 2)
  const height = Math.ceil(b.height + PADDING * 2)
  const fill = background === 'theme' ? `background-color:${getComputedStyle(canvas).backgroundColor};` : ''
  const svg = await snapshotSvg(viewport, {
    width,
    height,
    rootStyle: `width:${width}px;height:${height}px;transform:translate(${PADDING - b.x}px, ${PADDING - b.y}px) scale(1);${fill}`,
    fontCSS: latinFontCSS(await getFontEmbedCSS(viewport)),
    onProgress,
  })
  if (format === 'svg') return { blob: new Blob([svg], { type: 'image/svg+xml' }), scale: 1 }
  const scale = pngScale(width, height)
  return { blob: await toPng(svg, width, height, scale), scale }
}

/** Dibuja el SVG en un lienzo y lo codifica con toBlob, que no bloquea la ventana (toDataURL tardaba ~60 s). */
async function toPng(svg: string, width: number, height: number, scale: number): Promise<Blob> {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(txt.exportImage.couldntCreateTheImageCanvas)
  ctx.scale(scale, scale)
  ctx.drawImage(img, 0, 0, width, height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(txt.exportImage.theBrowserCouldntCreateThe))), 'image/png'),
  )
}
