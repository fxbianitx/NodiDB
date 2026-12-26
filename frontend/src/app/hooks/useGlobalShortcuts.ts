import { useEffect, useRef } from 'react'
import { isDesktopApp } from '@/app/api'
import { getCommands } from '@/app/commands/commandRegistry'
import { alternateShortcuts, isBrowserShortcut, matchesAnyShortcut, matchesShortcut } from '@/app/utils/shortcuts'

/**
 * Registra los atajos globales a partir del registro central de comandos (⌘ en Mac, Ctrl en el resto, más los
 * alternativos de cada sistema, como F5 en Windows). Sin conexión (pantalla de conexiones) solo funcionan los
 * comandos marcados como `global`.
 *
 * Los comandos `bindGlobal: false` los atiende otro componente (Monaco) cuando tiene el foco; fuera de él, sus
 * atajos alternativos (F5…) también funcionan aquí. Lo que ya gestionó otro componente (`defaultPrevented`) no
 * se repite.
 */
export function useGlobalShortcuts(connected: boolean): void {
  const connectedRef = useRef(connected)
  connectedRef.current = connected

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      const hit = getCommands().find(
        (c) =>
          c.shortcut &&
          (connectedRef.current || c.global) &&
          (c.bindGlobal !== false
            ? matchesAnyShortcut(e, c.shortcut)
            : alternateShortcuts(c.shortcut).some((s) => matchesShortcut(e, s))) &&
          (c.when?.() ?? true),
      )
      if (hit) {
        e.preventDefault()
        hit.run()
        return
      }
      // En la app instalada, que F5 o Ctrl+P no recarguen ni impriman la ventana (en desarrollo sí: recargar).
      if (isDesktopApp() && import.meta.env.PROD && isBrowserShortcut(e)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
