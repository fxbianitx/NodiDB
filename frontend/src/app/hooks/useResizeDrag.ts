import { useRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'

interface Options {
  axis: 'horizontal' | 'vertical'
  /** Borde donde está el tirador: 'end' (derecha/abajo) o 'start' (izquierda/arriba). */
  edge: 'start' | 'end'
  min: number
  max?: number
  /** Máximo como fracción del contenedor padre. */
  maxRatio?: number
  onResize: (size: number) => void
}

export function useResizeDrag({ axis, edge, min, max, maxRatio, onResize }: Options) {
  const panelRef = useRef<HTMLDivElement>(null)

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const el = panelRef.current
    if (!el || !el.parentElement) return
    e.preventDefault()
    const horizontal = axis === 'horizontal'
    const parent = el.parentElement.getBoundingClientRect()
    const parentSize = horizontal ? parent.width : parent.height
    const limit = Math.min(max ?? Infinity, maxRatio ? parentSize * maxRatio : Infinity)
    const startPos = horizontal ? e.clientX : e.clientY
    const startSize = horizontal ? el.offsetWidth : el.offsetHeight
    const sign = edge === 'end' ? 1 : -1
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    document.body.style.cursor = horizontal ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'

    const move = (ev: PointerEvent) => {
      const delta = ((horizontal ? ev.clientX : ev.clientY) - startPos) * sign
      onResize(Math.round(Math.min(limit, Math.max(min, startSize + delta))))
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }

  /** Flechas: ±16 px (±64 con Shift). Para tiradores enfocables (role="separator"). */
  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    const el = panelRef.current
    if (!el || !el.parentElement) return
    const horizontal = axis === 'horizontal'
    const grow = horizontal ? (edge === 'end' ? 'ArrowRight' : 'ArrowLeft') : edge === 'end' ? 'ArrowDown' : 'ArrowUp'
    const shrink = horizontal ? (edge === 'end' ? 'ArrowLeft' : 'ArrowRight') : edge === 'end' ? 'ArrowUp' : 'ArrowDown'
    if (e.key !== grow && e.key !== shrink) return
    e.preventDefault()
    const parent = el.parentElement.getBoundingClientRect()
    const limit = Math.min(max ?? Infinity, maxRatio ? (horizontal ? parent.width : parent.height) * maxRatio : Infinity)
    const step = (e.shiftKey ? 64 : 16) * (e.key === grow ? 1 : -1)
    const current = horizontal ? el.offsetWidth : el.offsetHeight
    onResize(Math.round(Math.min(limit, Math.max(min, current + step))))
  }

  return { panelRef, onPointerDown, onKeyDown }
}
