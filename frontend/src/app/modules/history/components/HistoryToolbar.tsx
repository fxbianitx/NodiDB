import { Trash2 } from 'lucide-react'
import { IconButton, SearchInput, Select } from '@/app/components/ui'
import { ALL_CONNECTIONS } from '../constants/history.constants'
import type { StatusFilter } from '../types/history.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  search: string
  onSearch: (v: string) => void
  connections: { id: string; name: string }[]
  connectionId: string
  onConnection: (id: string) => void
  status: StatusFilter
  onStatus: (s: StatusFilter) => void
  canClear: boolean
  onClear: () => void
}

export default function HistoryToolbar(p: Props) {
  return (
    <div className="space-y-1.5 px-2 pb-2">
      <SearchInput placeholder={txt.historyToolbar.searchHistory} aria-label={txt.historyToolbar.searchHistory2} value={p.search} onValueChange={p.onSearch} />
      <div className="flex items-center gap-1.5">
        <Select size="sm" className="min-w-0 flex-1" aria-label={common.connection} value={p.connectionId} onValueChange={p.onConnection} options={[{ value: ALL_CONNECTIONS, label: txt.historyToolbar.allConnections }, ...p.connections.map((c) => ({ value: c.id, label: c.name }))]} />
        <Select size="sm" className="w-28" aria-label={txt.historyToolbar.status} value={p.status} onValueChange={(v) => p.onStatus(v as StatusFilter)} options={[{ value: 'all', label: txt.historyToolbar.all }, { value: 'success', label: txt.historyToolbar.successful }, { value: 'error', label: txt.historyToolbar.failed }]} />
        <IconButton label={txt.historyToolbar.clearHistory} size="sm" disabled={!p.canClear} onClick={p.onClear}><Trash2 size={13} /></IconButton>
      </div>
    </div>
  )
}
