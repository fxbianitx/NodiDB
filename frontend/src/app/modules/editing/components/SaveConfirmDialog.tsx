import { Button, Dialog } from '@/app/components/ui'
import { EnvironmentBadge, type Connection } from '@/app/modules/connections'
import type { RowEditor } from '../hooks/useRowEditor'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Producción: antes de guardar se muestran las sentencias exactas que se van a ejecutar. */
export default function SaveConfirmDialog({ editor, connection }: { editor: RowEditor; connection?: Connection }) {
  const phase = editor.phase
  const statements = phase.kind === 'confirm' ? phase.statements : []
  const n = statements.length
  const deletes = statements.filter((s) => s.startsWith('DELETE')).length
  return (
    <Dialog
      open={phase.kind === 'confirm'}
      onOpenChange={(o) => !o && editor.cancelConfirm()}
      title={txt.saveConfirmDialog.saveToProduction}
      description={txt.saveConfirmDialog.youreAboutToChangeIn(n, connection?.name ?? txt.saveConfirmDialog.thisConnection, deletes)}
      footer={
        <>
          <Button size="sm" onClick={editor.cancelConfirm}>{common.cancel}</Button>
          <Button size="sm" variant="primary" onClick={editor.confirm}>{common.save}</Button>
        </>
      }
    >
      {phase.kind === 'confirm' && (
        <div className="space-y-2">
          {connection && <EnvironmentBadge connection={connection} showDevelopment />}
          <pre className="max-h-60 overflow-auto rounded border border-border bg-bg p-2 font-mono text-[length:var(--fs-ui-sm)] whitespace-pre-wrap">{phase.statements.join('\n\n')}</pre>
          <p className="text-[11px] text-muted">{n === 1 ? txt.saveConfirmDialog.onlyThisRowIsWritten : txt.saveConfirmDialog.itsAllOrNothing}{txt.saveConfirmDialog.insideATransactionYouCan}</p>
        </div>
      )}
    </Dialog>
  )
}
