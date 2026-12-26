import { matchesText } from '@/app/utils/searchText'
import type { SavedQuery } from '../types/saved-query.types'

export interface SavedGroup {
  folder: string
  queries: SavedQuery[]
}

export const listFolders = (queries: SavedQuery[], extra: string[]): string[] => [...new Set([...queries.map((q) => q.folder), ...extra])]

const matches = (q: SavedQuery, needle: string) =>
  !needle || [q.name, q.description ?? '', q.sql].some((v) => matchesText(v, needle))

export function groupSaved(queries: SavedQuery[], extra: string[], search: string): SavedGroup[] {
  const needle = search.trim()
  return listFolders(queries, extra)
    .map((folder) => ({ folder, queries: queries.filter((q) => q.folder === folder && matches(q, needle)) }))
    .filter((g) => !needle || g.queries.length > 0)
}
