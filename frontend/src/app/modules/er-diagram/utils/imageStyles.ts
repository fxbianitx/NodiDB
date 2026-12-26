/**
 * Qué se copia de cada elemento al exportar el diagrama como imagen. html-to-image copiaba en línea las ~430
 * propiedades calculadas de cada elemento: con 65 tablas eran ~35 s de ventana congelada y con 424 no terminaba.
 * Aquí van solo las que cambian cómo se ve una tabla o una línea.
 */

const SIDES = ['top', 'right', 'bottom', 'left']
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']

/** Elementos HTML (y la etiqueta <svg> de cada icono o del lienzo de líneas, que se coloca como uno más). */
export const HTML_PROPS = [
  'display', 'position', ...SIDES, 'z-index', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width',
  ...SIDES.map((s) => `margin-${s}`),
  ...SIDES.map((s) => `padding-${s}`),
  ...SIDES.flatMap((s) => [`border-${s}-width`, `border-${s}-style`, `border-${s}-color`]),
  ...CORNERS.map((c) => `border-${c}-radius`),
  'background-color', 'background-image', 'box-shadow', 'opacity', 'visibility', 'overflow-x', 'overflow-y',
  'transform', 'transform-origin',
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'justify-content',
  'row-gap', 'column-gap', 'grid-template-columns', 'grid-column',
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant-numeric', 'line-height', 'letter-spacing',
  'text-align', 'text-transform', 'text-decoration-line', 'text-overflow', 'text-shadow', 'white-space', 'vertical-align',
]

/** Formas dentro de un SVG (líneas, puntas, trazos de los iconos): solo lo que las pinta. */
export const SVG_PROPS = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap',
  'stroke-linejoin', 'stroke-opacity', 'opacity', 'marker-start', 'marker-mid', 'marker-end', 'display', 'visibility',
  'transform', 'transform-origin', 'color', 'font-family', 'font-size', 'font-weight', 'mix-blend-mode',
]

/** Estilo en línea con las propiedades dadas, tal como las calcula el navegador (las variables ya resueltas). */
export function pickStyle(style: Pick<CSSStyleDeclaration, 'getPropertyValue'>, props: readonly string[]): string {
  let out = ''
  for (const p of props) {
    const v = style.getPropertyValue(p)
    if (v) out += `${p}:${v};`
  }
  return out
}

/**
 * Agrupa estilos repetidos en clases: casi todas las filas de todas las tablas tienen el mismo estilo,
 * así que la imagen lleva unas decenas de reglas en lugar de miles de estilos en línea.
 */
export function styleClasses(styles: readonly string[]): { names: string[]; css: string } {
  const byStyle = new Map<string, string>()
  const names = styles.map((s) => {
    let name = byStyle.get(s)
    if (!name) byStyle.set(s, (name = `c${byStyle.size.toString(36)}`))
    return name
  })
  return { names, css: [...byStyle].map(([s, name]) => `.${name}{${s}}`).join('') }
}

/** Solo las fuentes con caracteres latinos (U+0-FF), sin repetidas: con todas, la imagen llevaba ~9 MB de fuentes. */
export function latinFontCSS(css: string): string {
  const seen = new Set<string>()
  return css
    .split('@font-face')
    .slice(1)
    .filter((block) => {
      if (!/unicode-range:\s*U\+0-FF\b/i.test(block)) return false
      const key = ['font-family', 'font-weight', 'font-style'].map((p) => block.match(new RegExp(`${p}:\\s*([^;]+)`))?.[1]).join('|')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((block) => `@font-face${block}`)
    .join('\n')
}

/** Más de esto el navegador no crea el lienzo o tarda demasiado en codificar el PNG. */
const MAX_SIDE = 16_384
const MAX_PIXELS = 32_000_000

/** Escala del PNG: el doble para que se lea nítido, salvo que el lienzo resultante sea demasiado grande. */
export function pngScale(width: number, height: number): number {
  return Math.min(2, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (width * height)))
}
