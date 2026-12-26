import { Loader2 } from 'lucide-react'
import { ErrorBoundary } from '@/app/components/shared'
import { TooltipProvider, Toaster } from '@/app/components/ui'
import { ThemeProvider } from '@/app/context/theme/ThemeContext'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { common, useLocale } from '@/app/i18n'
import { useGlobalShortcuts } from '@/app/hooks/useGlobalShortcuts'
import { useAgentRequests } from '@/app/modules/agents'
import { ConnectionsHome, SecretPromptDialog, useWindowConnection } from '@/app/modules/connections'
import { SavedQueryDialogs } from '@/app/modules/saved-queries'
import { ThemeMenu, ThemePicker, useApplySettings, useUpdateSettings } from '@/app/modules/settings'
import { useAutoUpdateCheck } from '@/app/modules/updates'
import { WorkspacePage } from '@/app/modules/workspace'

/**
 * Cada ventana tiene una conexión. Sin conexión solo se ve la pantalla de conexiones;
 * al conectar aparece el espacio de trabajo de esa conexión.
 */
function WindowContent() {
  const connected = useActiveConnectionStore((s) => s.active !== null)
  const booting = useWindowConnection()
  useGlobalShortcuts(connected)
  useAgentRequests()
  useApplySettings()

  if (booting && !connected) {
    return (
      <div className="flex h-screen items-center justify-center gap-2 bg-bg text-[13px] text-muted">
        <Loader2 size={14} className="animate-spin" />{common.app.connecting}
      </div>
    )
  }
  if (!connected) return <ConnectionsHome titleActions={<ThemeMenu />} />
  return (
    <>
      <WorkspacePage />
      <SavedQueryDialogs />
    </>
  )
}

export default function App() {
  useLocale() // cambiar de idioma vuelve a dibujar toda la app sin perder su estado
  useAutoUpdateCheck(useUpdateSettings().autoCheck)
  return (
    <ThemeProvider>
      <TooltipProvider>
        {/* Último recurso: un error que nadie más atrapa no deja la ventana en blanco. */}
        <ErrorBoundary title={common.app.theWindow} extra={{ label: common.app.reloadWindow, onClick: () => window.location.reload() }} className="h-screen bg-bg">
          <WindowContent />
        </ErrorBoundary>
        <SecretPromptDialog />
        <ThemePicker />
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  )
}
