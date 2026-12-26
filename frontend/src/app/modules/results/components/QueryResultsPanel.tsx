import { useState } from 'react'
import { ErrorBoundary } from '@/app/components/shared'
import { useQueryStatus, useRunControls } from '@/app/modules/query-editor'
import { useFileExport } from '../hooks/useFileExport'
import { tableParts } from '../utils/fileExport'
import { guessTableName } from '../utils/serialize'
import ResultsPanelView from './ResultsPanelView'
import { txt } from '../i18n'

/** Pestaña "Resultados" del panel inferior para una pestaña de consulta. */
export default function QueryResultsPanel({ tabId }: { tabId: string }) {
  const status = useQueryStatus(tabId)
  const controls = useRunControls(tabId)
  const { exportAs } = useFileExport()
  const run = status?.run
  // El sub-resultado activo se reinicia en cada ejecución nueva.
  const [active, setActive] = useState({ runId: '', index: 0 })
  const activeIndex = run && active.runId === run.runId ? active.index : 0

  return (
    // Un resultado que no se pudo dibujar no bloquea al siguiente: cada ejecución empieza limpia.
    <ErrorBoundary key={run?.runId} title={txt.resultsPanelView.theResults}>
      <ResultsPanelView
        run={run}
        elapsedMs={controls.elapsedMs}
        loadingMore={controls.loadingMore}
        activeIndex={activeIndex}
        onActiveChange={(index) => run && setActive({ runId: run.runId, index })}
        onCancel={controls.cancel}
        onGoToError={controls.goToError}
        onLoadMore={(i) => void controls.loadMore(i)}
        onExport={(format, i) => {
          const r = run?.results[i]
          if (!run || !r) return
          const table = guessTableName(r.statement)
          void exportAs(format, {
            connectionId: run.connectionId,
            database: run.database ?? '',
            sql: r.statement,
            table: tableParts(table),
            baseName: table === txt.serialize.defaultTable ? txt.serialize.defaultFileName : tableParts(table).pop() ?? txt.serialize.defaultFileName,
            loaded: { columns: r.columns, rows: r.rows },
          })
        }}
      />
    </ErrorBoundary>
  )
}
