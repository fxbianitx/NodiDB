import { useMemo } from 'react'
import type { CursorPosition, StatementRange } from '../types/query.types'
import { lineColumnToOffset, statementAtOffset } from '../utils/sqlScan'

/** Sentencia bajo el cursor (separa por ";" ignorando comillas y comentarios). */
export function useStatementAtCursor(sql: string, cursor: CursorPosition): StatementRange | null {
  return useMemo(
    () => statementAtOffset(sql, lineColumnToOffset(sql, cursor.line, cursor.column)),
    [sql, cursor.line, cursor.column],
  )
}
