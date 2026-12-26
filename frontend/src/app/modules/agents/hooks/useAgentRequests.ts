import { useEffect } from 'react'
import { isDesktopApp } from '@/app/api'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { isMainWindow } from '@/app/context/window'
import { onAgentRequests, takeAgentRequests } from '../services/agentsService'
import { applyPendingFor, listenForwarded, routeRequest } from '../utils/agentRouter'

/**
 * Recibe lo que piden los agentes de IA y los enlaces nodidb:// (abrir una tabla filtrada o una consulta).
 * Se monta una vez por ventana.
 */
export function useAgentRequests(): void {
  const activeId = useActiveConnectionStore((s) => s.active?.id)

  useEffect(() => {
    if (!isDesktopApp()) return
    let stop = () => {}
    let cancelled = false
    const stopForwarded = listenForwarded()
    void (async () => {
      if (!(await isMainWindow())) return
      // En orden: si llegan varias, se abren una tras otra.
      let queue = Promise.resolve()
      const drain = () => {
        queue = queue.then(async () => {
          for (const r of await takeAgentRequests().catch(() => [])) await routeRequest(r)
        })
      }
      const unlisten = await onAgentRequests(drain)
      if (cancelled) return unlisten()
      stop = unlisten
      // Lo que llegó antes de que la ventana cargara (p. ej. un enlace que abrió la app).
      drain()
    })()
    return () => {
      cancelled = true
      stop()
      stopForwarded()
    }
  }, [])

  // Al conectar (ventana nueva abierta para un agente, o tras pedir la contraseña), abrir lo pendiente.
  useEffect(() => {
    if (activeId && isDesktopApp()) applyPendingFor(activeId)
  }, [activeId])
}
