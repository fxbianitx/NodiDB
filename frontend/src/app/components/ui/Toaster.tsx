import { Toaster as Sonner } from 'sonner'
import { useTheme } from '@/app/context/theme/useTheme'

/** Notificaciones (sonner): abajo a la derecha, compactas, con los colores del tema. */
export default function Toaster() {
  const { resolved } = useTheme()
  return (
    <Sonner
      theme={resolved}
      position="bottom-right"
      // Por encima de la StatusBar (24 px).
      offset={{ bottom: 32, right: 12 }}
      gap={6}
      visibleToasts={4}
      duration={3500}
      toastOptions={{
        style: {
          background: 'var(--bg-panel)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          borderRadius: '6px',
          fontSize: 'var(--fs-ui-sm)',
          boxShadow: 'var(--shadow-toast)',
          width: 'auto',
          maxWidth: '360px',
        },
      }}
    />
  )
}
