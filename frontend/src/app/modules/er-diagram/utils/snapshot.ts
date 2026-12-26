import { HTML_PROPS, pickStyle, styleClasses, SVG_PROPS } from './imageStyles'

const SVG_NS = 'http://www.w3.org/2000/svg'
/** Elementos que se leen antes de ceder el hilo: así la ventana sigue respondiendo y se puede ver el avance. */
const CHUNK = 400

export interface SnapshotOptions {
  width: number
  height: number
  /** Estilo extra del elemento raíz (tamaño, encuadre y fondo). */
  rootStyle: string
  /** @font-face de las fuentes que usa el diagrama. */
  fontCSS: string
  /** Avance de 0 a 1. */
  onProgress?: (done: number) => void
}

/** Cede el hilo sin el retraso mínimo de setTimeout. */
const yieldToBrowser = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => resolve()
    channel.port2.postMessage(null)
  })

const isSvg = (el: Element) => el.namespaceURI === SVG_NS
/** Las formas dentro de un SVG solo necesitan lo que las pinta; la etiqueta <svg> se coloca como un elemento más. */
const propsFor = (el: Element) => (isSvg(el) && el.localName !== 'svg' ? SVG_PROPS : HTML_PROPS)

/**
 * Copia de `source` como SVG (HTML dentro de un foreignObject), con los estilos calculados de cada elemento.
 * Los elementos HTML van con clases (los estilos se repiten mucho); los de SVG, en línea, que es como se dibujan.
 */
export async function snapshotSvg(source: HTMLElement, { width, height, rootStyle, fontCSS, onProgress }: SnapshotOptions): Promise<string> {
  const clone = source.cloneNode(true) as HTMLElement
  const originals = [source, ...source.querySelectorAll('*')]
  const copies = [clone, ...clone.querySelectorAll('*')]

  const styles: string[] = []
  for (let i = 0; i < originals.length; i++) {
    if (i > 0 && i % CHUNK === 0) {
      onProgress?.(i / originals.length)
      await yieldToBrowser()
    }
    styles.push(pickStyle(getComputedStyle(originals[i]), propsFor(originals[i])))
  }
  styles[0] += rootStyle

  const htmlIndexes = copies.flatMap((el, i) => (isSvg(el) ? [] : [i]))
  const { names, css } = styleClasses(htmlIndexes.map((i) => styles[i]))
  htmlIndexes.forEach((i, k) => {
    copies[i].removeAttribute('style')
    copies[i].setAttribute('class', names[k])
  })
  copies.forEach((el, i) => {
    if (!isSvg(el)) return
    el.removeAttribute('class')
    el.setAttribute('style', styles[i])
  })

  const style = document.createElement('style')
  style.textContent = fontCSS + css
  clone.prepend(style)

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  const object = document.createElementNS(SVG_NS, 'foreignObject')
  object.setAttribute('width', '100%')
  object.setAttribute('height', '100%')
  object.append(clone)
  svg.append(object)
  onProgress?.(1)
  return new XMLSerializer().serializeToString(svg)
}
