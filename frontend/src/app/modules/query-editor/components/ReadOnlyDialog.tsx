import { Lock } from 'lucide-react'
import { Button, Dialog } from '@/app/components/ui'
import type { BlockedStatement } from '../types/query.types'
import { txt } from '../i18n'

interface Props {
  blocked: BlockedStatement | null
  onClose: () => void
}

export default function ReadOnlyDialog({ blocked, onClose }: Props) {
  return (
    <Dialog
      open={blocked !== null}
      onOpenChange={(o) => !o && onClose()}
      title={txt.readOnlyDialog.connectionInReadOnlyMode}
      description={txt.readOnlyDialog.thisConnectionDoesntAllowWrite}
      footer={<Button size="sm" variant="primary" onClick={onClose}>{txt.readOnlyDialog.gotIt}</Button>}
    >
      {blocked && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[length:var(--fs-ui-sm)] text-muted">
            <Lock size={12} /> {txt.readOnlyDialog.blockedStatement}<span className="font-mono text-error">{blocked.keyword}</span>)
          </p>
          <pre className="max-h-40 overflow-auto rounded border border-border bg-bg p-2 font-mono text-[length:var(--fs-ui-sm)] whitespace-pre-wrap">{blocked.statement}</pre>
        </div>
      )}
    </Dialog>
  )
}
