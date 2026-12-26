import { ConnectionDot, StatusBar } from '@/app/components/shared'
import { Badge } from '@/app/components/ui'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { useQueryStatus } from '@/app/modules/query-editor'
import { useSelectionStatsValue } from '@/app/modules/results'
import { isProduction } from '@/app/utils/connection'
import { connectionActions, getConnectionById, getEngine, useConnectionState } from '@/app/modules/connections'
import { useExplorerDatabase } from '@/app/modules/explorer'
import { AccessBadge, useConnectionAccess } from '@/app/modules/editing'
import { ZoomIndicator } from '@/app/modules/settings'
import { formatDecimal, formatDuration, formatNumber } from '@/app/utils/format'
import { useWorkspaceTabs } from '../hooks/useWorkspaceTabs'
import { txt } from '../i18n'

export default function WorkspaceStatusBar() {
  const c = useActiveConnectionStore((s) => s.active)
  // La base que se muestra es la elegida en la barra lateral (la que usan las consultas).
  const database = useExplorerDatabase(c?.id) ?? c?.database
  const { activeTab } = useWorkspaceTabs()
  const q = useQueryStatus(activeTab?.kind === 'query' ? activeTab.id : null)
  const run = q?.run
  const stats = useSelectionStatsValue()
  // Lo que la sesión puede hacer de verdad (ajuste «Solo lectura», réplica, permisos del servidor…).
  const access = useConnectionAccess(c?.id, database)
  const { readOnly } = useConnectionState(c?.id)
  const runText =
    run?.status === 'running'
      ? txt.workspaceStatusBar.running
      : run && run.durationMs !== undefined && q?.rows !== null && q?.rows !== undefined
        ? txt.workspaceStatusBar.durationAndRows(formatDuration(run.durationMs), formatNumber(q.rows))
        : txt.workspaceStatusBar.noRun
  const production = c ? isProduction(c) : false
  const badgeTone = production ? 'border-on-solid/40 text-on-solid' : undefined

  const left = c ? (
    <>
      <ConnectionDot color={c.color} className={production ? 'ring-1 ring-on-solid' : undefined} />
      <span className="font-medium">{c.name}</span>
      <Badge size="sm" className={badgeTone}>
        {getEngine(c.engine).name}
      </Badge>
      <span className="font-mono">{database}</span>
      {access && (
        <AccessBadge
          access={access}
          className={badgeTone}
          readOnly={
            c && getConnectionById(c.id)
              ? { on: Boolean(readOnly), production, onChange: (on) => connectionActions.setReadOnly(c.id, on) }
              : undefined
          }
        />
      )}
    </>
  ) : (
    <span className="text-muted">{txt.workspaceStatusBar.noConnection}</span>
  )

  const right = (
    <>
      {stats && (
        <span className="font-mono" aria-live="polite">
          {txt.workspaceStatusBar.count} {formatNumber(stats.count)}
          {stats.numeric &&
            txt.workspaceStatusBar.sumAverageMinMax(formatDecimal(stats.numeric.sum), formatDecimal(stats.numeric.avg), formatDecimal(stats.numeric.min), formatDecimal(stats.numeric.max))}
        </span>
      )}
      {q && (
        <span className="font-mono">
          Ln {q.cursor.line}, Col {q.cursor.column}
        </span>
      )}
      <span className="font-mono">{runText}</span>
      <ZoomIndicator />
    </>
  )

  return <StatusBar left={left} right={right} leftTone={production ? 'danger' : 'default'} />
}
