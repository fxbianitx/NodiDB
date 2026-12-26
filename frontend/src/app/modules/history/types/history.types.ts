import type { ConnectionColor } from '@/app/context/connection/connection.types'

export type HistoryStatus = 'success' | 'error' | 'cancelled'

export interface QueryHistoryEntry {
  id: string
  sql: string
  connectionId: string
  connectionName: string
  connectionColor: ConnectionColor
  database: string
  executedAt: string
  durationMs: number
  status: HistoryStatus
  rowCount?: number
  errorMessage?: string
}

export type StatusFilter = 'all' | 'success' | 'error'

export interface DayGroup {
  key: string
  label: string
  entries: QueryHistoryEntry[]
}
