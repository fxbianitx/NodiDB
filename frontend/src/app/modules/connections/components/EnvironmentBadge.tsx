import { Badge } from '@/app/components/ui'
import type { ConnectionColor, ConnectionEnvironment } from '@/app/context/connection/connection.types'
import { connectionColorVar, ENVIRONMENTS, environmentOf } from '@/app/utils/connection'

interface Props {
  connection: { environment?: ConnectionEnvironment; color: ConnectionColor; folder?: string }
  /** Mostrar también «Desarrollo» (por defecto se omite: es lo normal). */
  showDevelopment?: boolean
  className?: string
}

/** Etiqueta del entorno con su color: Producción en rojo, Preproducción en naranja… */
export default function EnvironmentBadge({ connection, showDevelopment = false, className }: Props) {
  const env = environmentOf(connection)
  if (env === 'development' && !showDevelopment) return null
  const info = ENVIRONMENTS[env]
  const color = connectionColorVar(info.color)
  return (
    <Badge size="sm" className={className} style={{ color, borderColor: color }} title={info.description}>
      {info.label}
    </Badge>
  )
}
