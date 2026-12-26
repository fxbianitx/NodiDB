import type { ConnectionColor, ConnectionEnvironment } from '@/app/context/connection/connection.types'
import { common } from '@/app/i18n'

export const connectionColorVar = (c: ConnectionColor): string => `var(--conn-${c})`

interface EnvironmentInfo {
  label: string
  /** Color de su etiqueta (independiente del color que el usuario da a la conexión). */
  color: ConnectionColor
  description: string
}

export const ENVIRONMENTS: Record<ConnectionEnvironment, EnvironmentInfo> = {
  development: { get label() { return common.environments.development }, color: 'green', get description() { return common.environments.noExtraWarningsExceptFor } },
  testing: { get label() { return common.environments.testing }, color: 'blue', get description() { return common.environments.noExtraWarningsExceptFor } },
  staging: { get label() { return common.environments.staging }, color: 'orange', get description() { return common.environments.warnsBeforeRunningHeavyQueries } },
  production: { get label() { return common.environments.production }, color: 'red', get description() { return common.environments.confirmsEveryWriteAndWarns } },
}

export const ENVIRONMENT_ORDER: ConnectionEnvironment[] = ['development', 'testing', 'staging', 'production']

interface WithEnvironment {
  environment?: ConnectionEnvironment
  color: ConnectionColor
  folder?: string
}

/** Entorno guardado o, en conexiones anteriores a este campo, el que indicaban el color rojo o la carpeta. */
export function environmentOf(c: WithEnvironment): ConnectionEnvironment {
  if (c.environment) return c.environment
  const folder = c.folder?.trim().toLowerCase()
  return c.color === 'red' || folder === 'producción' || folder === 'produccion' ? 'production' : 'development'
}

export const isProduction = (c: WithEnvironment): boolean => environmentOf(c) === 'production'

/** Producción y preproducción: se avisa antes de lanzar consultas pesadas. */
export const isSensitive = (c: WithEnvironment): boolean => ['production', 'staging'].includes(environmentOf(c))
