import { Gauge, TriangleAlert } from 'lucide-react'
import { Button, Dialog } from '@/app/components/ui'
import { EnvironmentBadge, type Connection } from '@/app/modules/connections'
import type { PendingRun } from '../hooks/useRunQuery'
import { common } from '@/app/i18n'
import { txt } from '../i18n'
import { formatNumber } from '@/app/utils/format'

interface Props {
  pending: PendingRun | null
  connection?: Connection
  onCancel: () => void
  onConfirm: () => void
}

const rows = (n: number) => formatNumber(Math.round(n))

const TITLES: Record<PendingRun['kind'], string> = {
  get destructive() { return txt.runConfirmDialog.confirmBulkChange },
  get production() { return txt.runConfirmDialog.writeToProduction },
  get heavy() { return txt.runConfirmDialog.heavyQuery },
}

/** Confirmación antes de ejecutar: qué hará cada sentencia peligrosa o cuántas filas recorrerá el plan. */
export default function RunConfirmDialog({ pending, connection, onCancel, onConfirm }: Props) {
  const harmful = pending?.kind !== 'heavy' && pending?.risks.some((r) => r.level === 'destructive')
  const name = connection?.name ?? txt.runConfirmDialog.thisConnection
  const description =
    pending?.kind === 'heavy'
      ? txt.runConfirmDialog.thePlanEstimatesItWill(rows(pending.estimate.scannedRows), name)
      : txt.runConfirmDialog.youreAboutToChangeData(name)
  return (
    <Dialog
      open={pending !== null}
      onOpenChange={(o) => !o && onCancel()}
      title={pending ? TITLES[pending.kind] : ''}
      description={description}
      footer={
        <>
          <Button size="sm" onClick={onCancel}>{common.cancel}</Button>
          <Button size="sm" variant={harmful ? 'danger' : 'primary'} onClick={onConfirm}>{pending?.kind === 'heavy' ? txt.runConfirmDialog.runAnyway : txt.runConfirmDialog.run}</Button>
        </>
      }
    >
      {pending && (
        <div className="space-y-2">
          {connection && <EnvironmentBadge connection={connection} showDevelopment />}
          {pending.kind === 'heavy' ? (
            <ul className="space-y-1">
              {pending.estimate.fullScans.map((s) => (
                <li key={s.table} className="flex items-center gap-1.5 text-[length:var(--fs-ui-sm)]">
                  <Gauge size={12} className="shrink-0 text-warning" />
                  <span className="font-mono">{s.table}</span>
                  <span className="text-muted">{txt.runConfirmDialog.fullScanRows(rows(s.rows))}</span>
                </li>
              ))}
              <li className="text-[11px] text-muted">{txt.runConfirmDialog.aFilterOnAnIndexed}</li>
            </ul>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-auto">
              {pending.risks.map((r, i) => (
                <li key={i} className="space-y-1">
                  <p className={`flex items-center gap-1.5 text-[11px] ${r.level === 'destructive' ? 'text-error' : 'text-muted'}`}>
                    <TriangleAlert size={12} className="shrink-0" />
                    {r.reason}
                  </p>
                  <pre className="max-h-28 overflow-auto rounded border border-border bg-bg p-2 font-mono text-[length:var(--fs-ui-sm)] whitespace-pre-wrap">{r.statement.trim()}</pre>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  )
}
