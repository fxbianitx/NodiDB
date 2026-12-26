import { BLOCKED_KEYWORDS } from '../constants/query.constants'
import type { BlockedStatement } from '../types/query.types'
import { maskSql, splitStatements } from './sqlScan'

const PATTERN = new RegExp(`\\b(${BLOCKED_KEYWORDS.join('|')})\\b`, 'i')

/** Primera sentencia de escritura (fuera de comentarios y cadenas), o null. */
export function findBlockedStatement(sql: string): BlockedStatement | null {
  for (const stmt of splitStatements(sql)) {
    const hit = PATTERN.exec(maskSql(stmt.text))
    if (hit) return { keyword: hit[1].toUpperCase(), statement: stmt.text }
  }
  return null
}
