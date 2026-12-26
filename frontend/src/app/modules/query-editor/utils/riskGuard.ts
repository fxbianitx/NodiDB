import { BLOCKED_KEYWORDS } from '../constants/query.constants'
import { maskSql, splitStatements } from './sqlScan'
import { txt } from '../i18n'

/** `write`: modifica datos o estructura. `destructive`: además afecta a una tabla entera o la elimina. */
export type RiskLevel = 'write' | 'destructive'

export interface StatementRisk {
  statement: string
  level: RiskLevel
  /** Qué hará, en palabras: «DELETE sin WHERE: borra todas las filas de orders». */
  reason: string
}

const WRITE = new RegExp(`\\b(${BLOCKED_KEYWORDS.join('|')})\\b`, 'i')
/** Vacía lo que va entre paréntesis (subconsultas, listas): solo cuenta la sentencia principal. */
function topLevel(masked: string): string {
  const out = masked.split('')
  let depth = 0
  for (let i = 0; i < out.length; i++) {
    if (out[i] === '(') depth++
    else if (out[i] === ')') depth = Math.max(0, depth - 1)
    else if (depth > 0 && out[i] !== '\n') out[i] = ' '
  }
  return out.join('')
}

/**
 * Nombre del objeto que empieza en `from` en el SQL ORIGINAL (en el enmascarado, `"Clientes"` son espacios).
 */
function nameAt(text: string, from: number): string {
  return /^\s*([\w$.]+|"[^"]*"(?:\.(?:"[^"]*"|[\w$]+))*|`[^`]*`(?:\.`[^`]*`)*|\[[^\]]*\])/.exec(text.slice(from))?.[1] ?? txt.riskGuard.theTable
}

function destructive(text: string): string | null {
  const flat = topLevel(maskSql(text))
  const hasWhere = /\bwhere\b/i.test(flat)
  const after = (re: RegExp) => {
    const m = re.exec(flat)
    return m ? { m, name: nameAt(text, m.index + m[0].trimEnd().length) } : null
  }
  let hit = after(/\bdelete\s+from\s+/i)
  if (hit && !hasWhere) return txt.riskGuard.deleteWithoutWhere(hit.name)
  hit = after(/\bupdate\s+/i)
  if (hit && /\bset\b/i.test(flat) && !hasWhere) return txt.riskGuard.updateWithoutWhere(hit.name)
  hit = after(/\btruncate\s+(?:table\s+)?/i)
  if (hit) return txt.riskGuard.truncateEmpties(hit.name)
  hit = after(/\bdrop\s+(table|database|schema|view|materialized\s+view|index|function|procedure|trigger|sequence|type|user|role)\s+(?:if\s+exists\s+)?/i)
  if (hit) return txt.riskGuard.drops(hit.m[1].toUpperCase().replace(/\s+/g, ' '), hit.name)
  if (/\balter\s+table\b[\s\S]*\bdrop\b/i.test(flat)) return txt.riskGuard.alterTableDropRemovesA
  return null
}

/** EXPLAIN sin ANALYZE no ejecuta nada. */
const onlyExplains = (masked: string) => /^\s*explain\b/i.test(masked) && !/^\s*explain\s+(\(.*\banalyze\b|analyze\b)/i.test(masked)

/** Sentencias que escriben (y cuáles de ellas son destructivas), en orden. */
export function analyzeRisks(sql: string): StatementRisk[] {
  const risks: StatementRisk[] = []
  for (const { text } of splitStatements(sql)) {
    const masked = maskSql(text)
    if (onlyExplains(masked)) continue
    const harm = destructive(text)
    if (harm) risks.push({ statement: text, level: 'destructive', reason: harm })
    else {
      const hit = WRITE.exec(masked)
      if (hit) risks.push({ statement: text, level: 'write', reason: txt.riskGuard.changesDataOrStructure(hit[1].toUpperCase()) })
    }
  }
  return risks
}

export interface ConfirmPolicy {
  production: boolean
  confirmProduction: boolean
  confirmDestructive: boolean
}

export type RunConfirmation =
  | { kind: 'destructive'; risks: StatementRisk[] }
  | { kind: 'production'; risks: StatementRisk[] }

/** ¿Hay que pedir confirmación antes de ejecutar? Lo destructivo, en cualquier entorno; cualquier escritura, en producción. */
export function confirmationFor(sql: string, p: ConfirmPolicy): RunConfirmation | null {
  const risks = analyzeRisks(sql)
  const harmful = risks.filter((r) => r.level === 'destructive')
  if (p.confirmDestructive && harmful.length) return { kind: p.production ? 'production' : 'destructive', risks: p.production ? risks : harmful }
  if (p.production && p.confirmProduction && risks.length) return { kind: 'production', risks }
  return null
}
