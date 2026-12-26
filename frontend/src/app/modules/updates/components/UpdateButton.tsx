import { Download, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { useUpdatesStore } from '../state/updatesStore'
import { txt } from '../i18n'

/** «Buscar actualizaciones» o, si hay versión nueva, «Instalar y reiniciar». */
export default function UpdateButton() {
  const status = useUpdatesStore((s) => s.status)
  const check = useUpdatesStore((s) => s.check)
  const install = useUpdatesStore((s) => s.install)

  if (status.kind === 'available') {
    return (
      <Button size="sm" variant="primary" onClick={() => void install()}>
        <Download size={13} />{txt.updateButton.installAndRestart}
      </Button>
    )
  }
  const working = status.kind === 'checking' || status.kind === 'downloading' || status.kind === 'restarting'
  return (
    <Button size="sm" disabled={working} onClick={() => void check()}>
      {working ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}{txt.updateButton.checkForUpdates}
    </Button>
  )
}
