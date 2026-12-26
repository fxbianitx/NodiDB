/** Lo que está bajo el ratón: una tabla, una línea o nada. */
export interface Hover {
  table: string | null
  edge: string | null
}

export const NO_HOVER: Hover = { table: null, edge: null }

export interface HoverIntent {
  /** El ratón entró en una tabla o línea: se resalta si se queda ahí `enterMs`. */
  enter: (hover: Hover) => void
  /** El ratón salió: se quita el resaltado tras `leaveMs`, salvo que antes entre en otra. */
  leave: () => void
  /** Descarta lo pendiente sin cambiar nada (al desmontar). */
  dispose: () => void
}

/**
 * Resaltado con intención: cruzar el diagrama con el ratón no resalta cada tabla que roza (cada resaltado atenúa
 * todo el lienzo y, con cientos de tablas, eso parpadeaba). Solo cuenta si el ratón se detiene, y al pasar de una
 * tabla a otra no se vuelve un instante al estado normal: lo pendiente lo sustituye lo siguiente.
 */
export function createHoverIntent(apply: (hover: Hover) => void, { enterMs = 150, leaveMs = 120 } = {}): HoverIntent {
  let timer: ReturnType<typeof setTimeout> | undefined
  const later = (hover: Hover, ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => apply(hover), ms)
  }
  return {
    enter: (hover) => later(hover, enterMs),
    leave: () => later(NO_HOVER, leaveMs),
    dispose: () => clearTimeout(timer),
  }
}
