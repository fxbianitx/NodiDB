import { Info, TriangleAlert } from 'lucide-react'
import { Field, Select, Switch } from '@/app/components/ui'
import { authMethodOf } from '../../engines/fieldValues'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import FieldGrid from './FieldGrid'
import { txt } from '../../i18n'

/** Método de autenticación del motor y sus campos. */
export default function AuthBlock({ form }: { form: ConnectionFormApi }) {
  const { engine, draft } = form
  const method = authMethodOf(engine, draft.authMethod)
  const hasSecrets = form.fields.auth.some((f) => f.kind === 'password')
  return (
    <div className="space-y-3.5">
      {engine.auth.length > 1 && (
        <Field label={txt.authBlock.method}>
          <Select
            aria-label={txt.authBlock.authenticationMethod}
            value={method.id}
            options={engine.auth.map((m) => ({ value: m.id, label: m.comingSoon ? txt.authBlock.comingSoon(m.label) : m.label, disabled: m.comingSoon && m.id !== method.id }))}
            onValueChange={form.setAuthMethod}
          />
        </Field>
      )}
      <p className="flex items-start gap-1.5 rounded-md bg-hover/50 px-2.5 py-2 text-[12px] text-muted">
        <Info size={13} className="mt-px shrink-0 text-faint" />
        {method.description}
      </p>
      {method.comingSoon && (
        <p className="flex items-start gap-1.5 rounded-md bg-warning/10 px-2.5 py-2 text-[12px] text-warning">
          <TriangleAlert size={13} className="mt-px shrink-0" />
          {txt.authBlock.thisMethodIsntAvailableYet}
        </p>
      )}
      <FieldGrid fields={form.fields.auth} form={form} />
      {hasSecrets && (
        <div>
          <Switch label={txt.authBlock.rememberPasswordsInTheSystem} checked={draft.saveSecrets} onCheckedChange={(v) => form.setField('saveSecrets', v)} />
          <p className="mt-1 pl-9 text-[11px] text-faint">{txt.authBlock.ifYouTurnThisOff}</p>
        </div>
      )}
    </div>
  )
}
