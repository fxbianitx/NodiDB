import type { RelationInfo } from '@/app/modules/explorer'

/** Una clave foránea de varias columnas llega como una relación por columna: aquí es una sola, «(anio, numero)». */
export function mergeCompositeKeys(relations: RelationInfo[]): RelationInfo[] {
  const keys = new Map<string, RelationInfo[]>()
  for (const r of relations) {
    const id = JSON.stringify([r.constraintName, r.fromTable, r.toTable])
    keys.set(id, [...(keys.get(id) ?? []), r])
  }
  const join = (names: string[]) => (names.length > 1 ? `(${names.join(', ')})` : names[0])
  return [...keys.values()].map((k) => ({ ...k[0], fromColumn: join(k.map((r) => r.fromColumn)), toColumn: join(k.map((r) => r.toColumn)) }))
}
