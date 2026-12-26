import * as RP from '@radix-ui/react-popover'
import { Lock, PenLine, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Badge, Switch } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { ConnectionAccess } from '../types/editing.types'
import { connectionAccessText } from '../utils/accessText'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  access: ConnectionAccess
  className?: string
  /** Ajuste «Solo lectura» de la conexión: si se da, se puede cambiar desde aquí. */
  readOnly?: {
    on: boolean
    production: boolean
    /** Aplica el ajuste (reabre la sesión). Devuelve si se aplicó. */
    onChange: (readOnly: boolean) => Promise<boolean>
  }
}

/**
 * Barra de estado: si la sesión puede escribir o por qué no (ajuste, réplica, servidor, archivo). Al pulsarlo
 * se ve la explicación y, si depende del ajuste «Solo lectura» de la conexión, se puede cambiar ahí mismo.
 */
export default function AccessBadge({ access, className, readOnly }: Props) {
  const text = connectionAccessText(access)
  const [busy, setBusy] = useState(false)
  // El ajuste se puede cambiar si es lo que bloquea, o si hoy se puede escribir (para volver a activarlo).
  const editable = readOnly && (access.writable || access.reason === 'read_only_setting')
  const toggle = async (on: boolean) => {
    if (!readOnly) return
    setBusy(true)
    try {
      await readOnly.onChange(on)
    } finally {
      setBusy(false)
    }
  }
  return (
    <RP.Root>
      <RP.Trigger asChild>
        <button type="button" className="cursor-pointer rounded outline-none focus-visible:ring-1 focus-visible:ring-accent" aria-label={txt.accessBadge.viewOrChange(text.label)}>
          <Badge size="sm" className={cn('hover:bg-hover', className)}>
            {access.writable ? <PenLine size={10} /> : <Lock size={10} />}
            {text.label}
          </Badge>
        </button>
      </RP.Trigger>
      <RP.Portal>
        <RP.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 w-80 max-w-[90vw] space-y-2.5 rounded-md border border-border bg-panel p-3 text-[length:var(--fs-ui-sm)] text-text shadow-[var(--shadow-popover)] outline-none"
        >
          <p className="flex items-center gap-1.5 font-medium">
            {access.writable ? <PenLine size={12} className="text-success" /> : <Lock size={12} className="text-muted" />}
            {text.label}
          </p>
          <p className="text-muted">{text.description}</p>
          {editable && readOnly && (
            <div className="space-y-1.5 border-t border-border pt-2.5">
              <Switch size="sm" label={common.readOnly} checked={readOnly.on} disabled={busy} onCheckedChange={(v) => void toggle(v)} />
              <p className="text-[11px] text-faint">{txt.accessBadge.appliesRightAwayTheConnection}</p>
              {readOnly.on && readOnly.production && (
                <p className="flex items-start gap-1.5 text-[11px] text-warning">
                  <TriangleAlert size={12} className="mt-px shrink-0" />
                  {txt.accessBadge.thisIsAProductionConnection}
                </p>
              )}
            </div>
          )}
          {!access.writable && !editable && <p className="text-[11px] text-faint">{txt.accessBadge.theServerDecidesThisIt}</p>}
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  )
}
