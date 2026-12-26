import { withDecimalMark } from '@/app/utils/format'
import { txt } from '../i18n'
import { getEngine, type DbEngine } from '@/app/modules/connections'

/** sql-formatter se carga la primera vez que se formatea (no entra en el arranque). */
export async function formatSql(sql: string, engine: DbEngine = 'postgres'): Promise<string> {
  const { format } = await import('sql-formatter')
  return format(sql, { language: getEngine(engine).dialect, keywordCase: 'upper', tabWidth: 2 })
}

/** El error de sql-formatter trae el volcado de su analizador: de ahí solo sirve dónde se atascó. */
export function formatError(e: unknown): string {
  const at = /at line (\d+) column (\d+)/.exec(e instanceof Error ? e.message : '')
  return at ? txt.queryEditor.couldntFormatAt(at[1], at[2]) : txt.queryEditor.couldntFormat
}

/** "1,2 s" para el contador en vivo. */
export const formatElapsed = (ms: number): string => `${withDecimalMark((ms / 1000).toFixed(1))} s`
