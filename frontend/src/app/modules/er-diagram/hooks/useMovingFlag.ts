import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * true mientras llegan avisos de movimiento (`ping`) y hasta `idleMs` después del último.
 * Sirve para gestos que React Flow no marca con inicio y fin claros (p. ej. arrastrar el minimapa
 * dispara inicio y fin en cada paso).
 */
export function useMovingFlag(idleMs: number) {
  const [moving, setMoving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ping = useCallback(() => {
    setMoving(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMoving(false), idleMs)
  }, [idleMs])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  return { moving, ping }
}
