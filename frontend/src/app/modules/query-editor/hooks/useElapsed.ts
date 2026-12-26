import { useEffect, useState } from 'react'
import type { QueryRun } from '../types/query.types'

/** Tiempo transcurrido de una ejecución (en vivo mientras corre). */
export function useElapsed(run: QueryRun | undefined): number {
  const [now, setNow] = useState(() => Date.now())
  const running = run?.status === 'running'
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [running])
  return running && run ? now - run.startedAt : (run?.durationMs ?? 0)
}
