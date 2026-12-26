import { Eye, Plug, Table2, Bookmark, Clock, Terminal } from 'lucide-react'
import { useMemo } from 'react'
import { categoryLabel, getAvailableCommands } from '@/app/commands/commandRegistry'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { useLocale } from '@/app/i18n'
import { useConnections } from '@/app/modules/connections'
import { useSchemaCatalog } from '@/app/modules/explorer'
import { useHistory, type QueryHistoryEntry } from '@/app/modules/history'
import { useSavedQueries, type SavedQuery } from '@/app/modules/saved-queries'
import { formatCompact } from '@/app/utils/format'
import { MAX_PER_GROUP, RECENT_COUNT } from '../constants/palette.constants'
import type { PaletteItem, TableRef } from '../types/palette.types'
import { fuzzyMatch } from '../utils/fuzzy'
import { parseQuery } from '../utils/parseQuery'
import { rankGroups } from '../utils/rankGroups'
import { connectionAddress } from '@/app/modules/connections'
import { txt } from '../i18n'

export interface PaletteHandlers {
  onOpenTable: (t: TableRef) => void
  onOpenSavedQuery: (q: SavedQuery) => void
  onOpenHistory: (e: QueryHistoryEntry) => void
}

const oneLine = (sql: string) => sql.replace(/\s+/g, ' ').trim().slice(0, 70)

/** Reúne acciones, conexiones, tablas, consultas guardadas y recientes, filtrados por la búsqueda. */
export function usePaletteItems(rawQuery: string, handlers: PaletteHandlers, close: () => void) {
  const locale = useLocale()
  const { mode, text } = parseQuery(rawQuery)
  const { active } = useActiveConnection()
  const { connections, connect } = useConnections()
  const catalog = useSchemaCatalog(active?.id ?? null, { engine: active?.engine, database: active?.database })
  const { queries } = useSavedQueries()
  const { groups } = useHistory()

  const items = useMemo(() => {
    const out: PaletteItem[] = []
    const done = (fn: () => void) => () => {
      close()
      setTimeout(fn, 0)
    }
    const push = (item: Omit<PaletteItem, 'indices' | 'score'>, haystack: string, extra = '') => {
      const m = fuzzyMatch(text, item.title)
      const fallback = !m && text ? fuzzyMatch(text, `${haystack} ${extra}`) : null
      if (text && !m && !fallback) return
      out.push({ ...item, indices: m?.indices ?? [], score: m?.score ?? (fallback ? fallback.score - 50 : 0) })
    }

    if (mode === 'all' || mode === 'actions')
      for (const c of getAvailableCommands())
        push({ id: `cmd:${c.id}`, group: 'actions', title: c.title, secondary: categoryLabel(c.category), icon: c.icon ?? Terminal, shortcut: c.shortcut, run: done(c.run) }, c.title, (c.keywords ?? []).join(' '))

    if (mode === 'all' && text)
      for (const c of connections.filter((x) => x.id !== active?.id))
        push({ id: `conn:${c.id}`, group: 'connections', title: txt.usePaletteItems.switchTo(c.name), secondary: connectionAddress(c), icon: Plug, run: done(() => void connect(c)) }, c.name, c.host)

    if ((mode === 'all' && text) || mode === 'tables')
      for (const t of active ? catalog.tables : [])
        push(
          { id: `table:${t.schema}.${t.name}`, group: 'tables', title: t.name, secondary: txt.usePaletteItems.rows(t.schema, formatCompact(t.estimatedRows)), icon: t.kind === 'table' ? Table2 : Eye,
            run: done(() => active && handlers.onOpenTable({ connectionId: active.id, database: active.database, schema: t.schema, table: t.name })) },
          `${t.schema}.${t.name}`,
        )

    if ((mode === 'all' && text) || mode === 'queries')
      for (const q of queries)
        push({ id: `saved:${q.id}`, group: 'savedQueries', title: q.name, secondary: q.folder, icon: Bookmark, run: done(() => handlers.onOpenSavedQuery(q)) }, q.name, q.description ?? '')

    if (mode === 'all' && !text)
      for (const e of groups.flatMap((g) => g.entries).slice(0, RECENT_COUNT))
        push({ id: `recent:${e.id}`, group: 'recent', title: oneLine(e.sql), secondary: e.connectionName, icon: Clock, run: done(() => handlers.onOpenHistory(e)) }, e.sql)

    return rankGroups(out, mode === 'tables' || mode === 'queries' ? 50 : MAX_PER_GROUP)
  }, [text, mode, active, connections, catalog.tables, queries, groups, locale]) // eslint-disable-line react-hooks/exhaustive-deps

  return { items, mode, ensureCatalog: catalog.ensureLoaded }
}
