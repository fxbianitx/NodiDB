import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CommandError } from '@/app/api'
import { useTheme } from '@/app/context/theme/useTheme'
import { explainPrefixOf, useConnections } from '@/app/modules/connections'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { useExplorerDatabase } from '@/app/modules/explorer'
import { openSaveQueryDialog, updateSavedQueryData } from '@/app/modules/saved-queries'
import { useEditorSettings } from '@/app/modules/settings'
import { useMonacoEditor } from '../hooks/useMonacoEditor'
import { useQueryTab } from '../hooks/useQueryTab'
import { useQueryTabsStore } from '../state/queryTabsStore'
import { useRunQuery } from '../hooks/useRunQuery'
import { useSqlCompletion } from '../hooks/useSqlCompletion'
import { registerActiveEditor } from '../state/activeEditor'
import { formatError, formatSql } from '../utils/format'
import RunConfirmDialog from './RunConfirmDialog'
import QueryToolbar from './QueryToolbar'
import ReadOnlyDialog from './ReadOnlyDialog'
import RunControls from './RunControls'
import SaveConflictDialog from './SaveConflictDialog'
import SqlEditor from './SqlEditor'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export interface QueryEditorProps {
  tabId: string
  connectionId?: string
  initialSql?: string
  /** Consulta guardada a la que nace vinculada la pestaña. */
  savedQueryId?: string
  onDirtyChange?: (dirty: boolean) => void
  /** Al guardar por primera vez, la pestaña toma el nombre de la consulta. */
  onRenameTab?: (title: string) => void
  /** La pestaña cambió de conexión (el workspace actualiza su metadato). */
  onConnectionChange?: (connectionId: string) => void
}

export default function QueryEditor({ tabId, connectionId, initialSql, savedQueryId, onDirtyChange, onRenameTab, onConnectionChange }: QueryEditorProps) {
  const { themeId } = useTheme()
  const editorSettings = useEditorSettings()
  const tab = useQueryTab(tabId, { connectionId, sql: initialSql, savedQueryId }, onDirtyChange)
  const { connections } = useConnections()
  // La consulta usa la conexión de la ventana y la base elegida en la barra lateral.
  const { active } = useActiveConnection()
  const connection = connections.find((c) => c.id === active?.id)
  const sidebarDatabase = useExplorerDatabase(active?.id)
  const { setConnection, setDatabase } = tab
  useEffect(() => {
    if (!active || tab.state.connectionId === active.id) return
    setConnection(active.id)
    onConnectionChange?.(active.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, tab.state.connectionId])
  useEffect(() => {
    if (sidebarDatabase && sidebarDatabase !== tab.state.database) setDatabase(sidebarDatabase)
  }, [sidebarDatabase, tab.state.database, setDatabase])
  const query = useRunQuery({ tab, connection })
  const canExplain = explainPrefixOf(connection?.engine) !== null
  const completion = useSqlCompletion({ connectionId: connection?.id, engine: connection?.engine, database: tab.state.database })

  const format = () => {
    const sql = tab.state.sql
    formatSql(sql, connection?.engine).then(
      // Si se siguió escribiendo mientras cargaba el formateador, no se pisa lo nuevo.
      (formatted) => {
        if (useQueryTabsStore.getState().tabs[tabId]?.sql === sql) tab.setSql(formatted)
      },
      (e) => toast.error(formatError(e)),
    )
  }

  /** Otra ventana guardó la misma consulta con otro SQL: se decide qué hacer con el de aquí. */
  const [conflict, setConflict] = useState(false)

  const saveAsNew = () => {
    const { sql } = tab.state
    openSaveQueryDialog({
      sql,
      connectionId: tab.state.connectionId,
      connectionName: connection?.name,
      onSaved: (saved) => {
        tab.link(saved.id, sql)
        onRenameTab?.(saved.name)
      },
    })
  }

  /** ⌘S: actualiza la consulta vinculada sin diálogo; si no hay vínculo abre "Guardar consulta". */
  const save = async ({ overwrite = false } = {}) => {
    const { savedQueryId: linked, sql, savedSql } = tab.state
    if (!linked) return saveAsNew()
    try {
      await updateSavedQueryData(linked, { sql, expectedSql: overwrite ? undefined : savedSql })
      tab.save()
      toast.success(txt.queryEditor.queryUpdated)
    } catch (e) {
      const code = e instanceof CommandError ? e.code : undefined
      if (code === 'SAVED_QUERY_CHANGED') return setConflict(true)
      toast.error(e instanceof Error ? e.message : common.saveFailed)
      // Se borró en otra ventana: lo escrito aquí se puede guardar como una nueva.
      if (code === 'NOT_FOUND') saveAsNew()
    }
  }

  const monaco = useMonacoEditor({
    tabId,
    initialCursor: tab.state.cursor,
    onCursorChange: tab.setCursor,
    registerCompletion: completion.register,
    error: query.run?.status === 'error' ? query.run.error : undefined,
    commands: { run: query.runDefault, runCurrent: () => query.runMode('current'), format, save: () => void save() },
  })

  // Publica las acciones del editor visible (comandos de la paleta e inserción desde el historial).
  const actions = useRef({ query, canExplain, format, save, insert: monaco.insertText })
  actions.current = { query, canExplain, format, save, insert: monaco.insertText }
  useEffect(
    () =>
      registerActiveEditor({
        tabId,
        run: () => actions.current.query.runDefault(),
        runCurrent: () => actions.current.query.runMode('current'),
        canExplain: () => actions.current.canExplain,
        explain: () => actions.current.query.runMode('explain'),
        format: () => actions.current.format(),
        save: () => void actions.current.save(),
        insertText: (t) => actions.current.insert(t),
      }),
    [tabId],
  )

  return (
    <div className="flex h-full flex-col">
      <QueryToolbar
        run={<RunControls running={query.running} elapsedMs={query.elapsedMs} hasSelection={query.hasSelection} canExplain={canExplain} onRunDefault={query.runDefault} onRun={query.runMode} onCancel={() => void query.cancel()} />}
        rowLimit={tab.state.rowLimit}
        onRowLimitChange={tab.setRowLimit}
        onFormat={format}
        onSave={() => void save()}
      />
      <div className="min-h-0 flex-1">
        <SqlEditor path={`query-${tabId}.sql`} value={tab.state.sql} onChange={tab.setSql} theme={themeId} editor={editorSettings} beforeMount={monaco.beforeMount} onMount={monaco.onMount} />
      </div>
      <ReadOnlyDialog blocked={query.blocked} onClose={query.closeBlocked} />
      <SaveConflictDialog
        open={conflict}
        onCancel={() => setConflict(false)}
        onSaveAsNew={() => {
          setConflict(false)
          saveAsNew()
        }}
        onReplace={() => {
          setConflict(false)
          void save({ overwrite: true })
        }}
      />
      <RunConfirmDialog pending={query.pending} connection={connection} onCancel={query.cancelPending} onConfirm={query.confirmPending} />
    </div>
  )
}
