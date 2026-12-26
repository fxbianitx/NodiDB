import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ALL_CONNECTIONS, DEFAULT_MAX_ENTRIES } from '../constants/history.constants'
import * as service from '../services/historyService'
import { useHistoryStore } from '../state/historyStore'
import type { QueryHistoryEntry, StatusFilter } from '../types/history.types'
import { groupByDay } from '../utils/groupByDay'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { common } from '@/app/i18n'
import { txt } from '../i18n'
import { useLocale } from '@/app/i18n'

const store = () => useHistoryStore.getState()

async function loadOnce() {
  if (store().loaded || store().loading) return
  store().setLoading(true)
  try {
    store().setEntries(await service.listHistory())
  } catch (e) {
    store().setLoadError(e instanceof Error ? e.message : txt.useHistory.couldntLoadTheHistory)
  }
}

/** API pública: añade una entrada (la llama el editor tras cada ejecución). */
export async function addHistoryEntry(entry: QueryHistoryEntry, max: number = DEFAULT_MAX_ENTRIES): Promise<void> {
  try {
    await service.addEntry(entry, max)
    store().prepend(entry, max)
  } catch {
    /* el historial nunca debe romper una ejecución */
  }
}

/** Historial: carga, búsqueda, filtros, agrupación por día y acciones. */
export function useHistory() {
  const { entries, loaded, loadError, remove, clear } = useHistoryStore()
  const [search, setSearch] = useState('')
  // Empieza filtrado por la conexión de la ventana; «Todas» sigue disponible en el filtro.
  const activeId = useActiveConnectionStore((st) => st.active?.id) ?? ALL_CONNECTIONS
  const [connectionId, setConnectionId] = useState(activeId)
  // Al cambiar de conexión en la ventana, el filtro la sigue.
  useEffect(() => setConnectionId(activeId), [activeId])
  const [status, setStatus] = useState<StatusFilter>('all')

  useEffect(() => {
    void loadOnce()
  }, [])

  const locale = useLocale()
  const connections = useMemo(() => {
    const map = new Map<string, string>()
    for (const e of entries) map.set(e.connectionId, e.connectionName)
    return [...map].map(([id, name]) => ({ id, name }))
  }, [entries])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return entries.filter(
      (e) =>
        (connectionId === ALL_CONNECTIONS || e.connectionId === connectionId) &&
        (status === 'all' || e.status === status) &&
        (!q || e.sql.toLowerCase().includes(q) || e.connectionName.toLowerCase().includes(q)),
    )
  }, [entries, search, connectionId, status])

  return {
    loading: !loaded && !loadError,
    loadError,
    retryLoad: () => void loadOnce(),
    total: entries.length,
    groups: useMemo(() => groupByDay(filtered), [filtered, locale]), // eslint-disable-line react-hooks/exhaustive-deps
    connections,
    search, setSearch, connectionId, setConnectionId, status, setStatus,
    resetFilters: () => {
      setSearch('')
      setConnectionId(activeId)
      setStatus('all')
    },
    removeEntry: async (id: string) => {
      await service.deleteEntry(id)
      remove(id)
    },
    clearAll: async () => {
      await service.clearHistory()
      clear()
      toast.success(txt.useHistory.historyCleared)
    },
    copySql: async (sql: string) => {
      try {
        await navigator.clipboard.writeText(sql)
        toast.success(common.sqlCopied)
      } catch {
        toast.error(common.copyFailed)
      }
    },
  }
}
