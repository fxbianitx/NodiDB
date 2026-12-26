import { registerMock } from '@/app/api/mockRegistry'
import { HISTORY_STORAGE_KEY } from '../constants/history.constants'
import type { QueryHistoryEntry } from '../types/history.types'

/** "Backend" local: persiste en localStorage con el mismo contrato que tendrá el backend real. */
const read = (): QueryHistoryEntry[] => {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as QueryHistoryEntry[]) : []
  } catch {
    return []
  }
}
const write = (entries: QueryHistoryEntry[]) => localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries))

const FAST: [number, number] = [10, 60]

registerMock('list_history', () => read(), { latency: FAST })

registerMock('add_history_entry', (args) => {
  const { entry, max } = args as { entry: QueryHistoryEntry; max: number }
  write([entry, ...read()].slice(0, Math.max(1, max)))
  return null
}, { latency: FAST })

registerMock('delete_history_entry', (args) => {
  const { id } = args as { id: string }
  write(read().filter((e) => e.id !== id))
  return null
}, { latency: FAST })

registerMock('clear_history', () => {
  write([])
  return null
}, { latency: FAST })
