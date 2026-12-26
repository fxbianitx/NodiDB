import { TriangleAlert } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/app/components/ui'
import EmptyState from './EmptyState'
import { common } from '@/app/i18n'

interface Props {
  children: ReactNode
  /** Qué falló, para el usuario (p. ej. «Esta pestaña»). */
  title: string
  /** Acción extra junto a «Reintentar» (p. ej. cerrar la pestaña o recargar la ventana). */
  extra?: { label: string; onClick: () => void }
  className?: string
}

interface State {
  error: Error | null
}

/**
 * Atrapa los errores al dibujar lo que envuelve. Sin esto, un error en cualquier componente
 * desmonta toda la app y la ventana se queda en blanco (sin forma de volver salvo reiniciar).
 * «Reintentar» vuelve a dibujar lo envuelto desde cero.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[NodiDB] ${this.props.title}:`, error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const { title, extra, className } = this.props
    return (
      <EmptyState
        icon={TriangleAlert}
        title={common.errorBoundary.ranIntoAnError(title)}
        description={error.message || String(error)}
        className={className}
        action={
          <div className="flex gap-2">
            <Button size="sm" onClick={() => this.setState({ error: null })}>{common.retry}</Button>
            {extra && <Button size="sm" variant="ghost" onClick={extra.onClick}>{extra.label}</Button>}
          </div>
        }
      />
    )
  }
}
