import { getEngine } from '../engines'
import type { DbEngine } from '../types/connection.types'

/** Lo que pide el plan de una sentencia en ese motor, o null si no se puede pedir. */
export const explainPrefixOf = (engine: DbEngine | undefined): string | null => {
  const own = engine && getEngine(engine).explainPlan
  return own === false ? null : own || 'EXPLAIN'
}
