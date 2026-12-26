import { useEffect } from 'react'
import { toast } from 'sonner'
import { isDesktopApp } from '@/app/api'
import { AUTO_CHECK_DELAY_MS, AUTO_CHECK_EVERY_MS, UPDATE_TOAST_ID } from '../constants/updates.constants'
import { useUpdatesStore } from '../state/updatesStore'
import { txt } from '../i18n'

const isMainWindow = async () => {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow().label === 'main'
}

/**
 * Solo en la ventana principal de la app de escritorio: busca al poco de abrir y luego cada pocas horas.
 * Si hay versión nueva, lo avisa una vez con un botón para instalar; los fallos no se avisan (sin red, etc.)
 * y quedan visibles en Ajustes → Acerca de.
 */
export function useAutoUpdateCheck(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !isDesktopApp()) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let notified: string | null = null

    const run = async () => {
      const status = await useUpdatesStore.getState().check()
      if (cancelled) return
      if (status.kind === 'available' && notified !== status.version) {
        notified = status.version
        toast(txt.useAutoUpdateCheck.nodiDBIsAvailable(status.version), {
          id: UPDATE_TOAST_ID,
          description: txt.useAutoUpdateCheck.itInstallsInTheBackground,
          duration: Infinity,
          action: { label: txt.useAutoUpdateCheck.installAndRestart, onClick: () => void useUpdatesStore.getState().install() },
          cancel: { label: txt.useAutoUpdateCheck.later, onClick: () => {} },
        })
      }
      timer = setTimeout(run, AUTO_CHECK_EVERY_MS)
    }

    isMainWindow().then((main) => {
      if (main && !cancelled) timer = setTimeout(run, AUTO_CHECK_DELAY_MS)
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [enabled])
}
