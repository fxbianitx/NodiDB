import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button, Dialog, IconButton } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Botón para cambiar la clave de los agentes. Pregunta antes: desconecta a los que usan la actual. */
export default function RegenerateKey({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton size="sm" label={txt.agentsSection.regenerateKey} disabled={disabled} onClick={() => setOpen(true)}>
        <RefreshCw size={13} />
      </IconButton>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={txt.agentsSection.regenerateKey}
        description={txt.agentsSection.regeneratingDisconnects}
        footer={
          <>
            <Button size="sm" onClick={() => setOpen(false)}>{common.cancel}</Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setOpen(false)
                onConfirm()
              }}
            >
              {txt.agentsSection.regenerateKey}
            </Button>
          </>
        }
      />
    </>
  )
}
