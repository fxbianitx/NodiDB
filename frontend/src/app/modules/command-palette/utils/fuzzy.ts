import { foldText } from '@/app/utils/searchText'

export interface FuzzyMatch {
  score: number
  indices: number[]
}

const isBoundary = (text: string, i: number) => i === 0 || /[\s._\-/:]/.test(text[i - 1])

/** Búsqueda difusa por subsecuencia: premia letras consecutivas y comienzos de palabra. */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = foldText(query.trim())
  if (!q) return { score: 0, indices: [] }
  const t = foldText(text)
  const direct = t.indexOf(q)
  if (direct >= 0) {
    return { score: 100 + (isBoundary(t, direct) ? 20 : 0) - direct, indices: Array.from({ length: q.length }, (_, k) => direct + k) }
  }
  const indices: number[] = []
  let score = 0
  let from = 0
  let prev = -2
  for (const ch of q.replace(/\s+/g, '')) {
    const i = t.indexOf(ch, from)
    if (i < 0) return null
    score += 1 + (i === prev + 1 ? 5 : 0) + (isBoundary(t, i) ? 4 : 0)
    indices.push(i)
    prev = i
    from = i + 1
  }
  return { score, indices }
}
