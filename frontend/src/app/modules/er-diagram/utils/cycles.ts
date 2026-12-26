import type { ErRelation } from '../types/er.types'

/**
 * Relaciones que "vuelven hacia atrás" porque cierran un ciclo
 * (p. ej. profesores.departamento_id → departamentos y departamentos.jefe_id → profesores).
 *
 * En un ciclo es imposible que todos los padres queden a la izquierda de sus hijas: una relación
 * tiene que ir al revés. Se eligen así (de más a menos prioritaria para mantenerse hacia delante):
 * 1. las FK obligatorias (NOT NULL); las opcionales (jefe_id, mentor_id…) suelen ser secundarias;
 * 2. las de padres con más hijas, para que las tablas "centrales" queden a la izquierda.
 * Cada relación se mantiene si no crea un ciclo con las ya aceptadas; si lo crea, se marca como inversa.
 */
export function backRelations(relations: ErRelation[]): Set<string> {
  const childrenCount = new Map<string, number>()
  for (const r of relations) childrenCount.set(r.toTable, (childrenCount.get(r.toTable) ?? 0) + 1)

  const ordered = relations
    .filter((r) => r.fromTable !== r.toTable)
    .sort((a, b) => Number(a.nullable) - Number(b.nullable) || (childrenCount.get(b.toTable) ?? 0) - (childrenCount.get(a.toTable) ?? 0))

  const out = new Map<string, Set<string>>()
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set([from])
    const stack = [from]
    while (stack.length) {
      const n = stack.pop()!
      if (n === to) return true
      for (const m of out.get(n) ?? []) {
        if (seen.has(m)) continue
        seen.add(m)
        stack.push(m)
      }
    }
    return false
  }

  const back = new Set<string>()
  for (const r of ordered) {
    // Arista padre → hija: si la hija ya llega al padre, añadirla cerraría un ciclo.
    if (reaches(r.fromTable, r.toTable)) back.add(r.id)
    else (out.get(r.toTable) ?? out.set(r.toTable, new Set()).get(r.toTable)!).add(r.fromTable)
  }
  return back
}
