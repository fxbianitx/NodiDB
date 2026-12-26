import { FolderOpen } from 'lucide-react'
import { Button, Field, Input, Select, Switch } from '@/app/components/ui'
import { cn } from '@/app/utils/cn'
import type { FieldDef } from '../../engines/engine.types'
import { isSecretKey, readField, secretName } from '../../engines/fieldValues'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import PasswordField from '../form/PasswordField'
import { txt } from '../../i18n'

const fieldId = (key: string) => `conn-${key.replace(/\./g, '-')}`

/** Dibuja un campo del registro según su tipo (texto, número, contraseña, archivo, lista, interruptor). */
export default function FieldControl({ field: f, form }: { field: FieldDef; form: ConnectionFormApi }) {
  const id = fieldId(f.key)
  const raw = readField(form.draft, f.key)
  const value = raw ?? f.defaultValue ?? ''
  const error = form.errors[f.key]
  const onBlur = () => form.blur(f.key)

  if (f.kind === 'switch') {
    return (
      <div>
        <Switch label={f.label} checked={Boolean(value)} onCheckedChange={(v) => form.setValue(f.key, v)} />
        {f.help && <p className="mt-1 pl-9 text-[11px] text-faint">{f.help}</p>}
      </div>
    )
  }

  const label = f.required ? `${f.label} *` : f.label
  const text = String(value)
  let control
  if (f.kind === 'select') {
    control = <Select aria-label={f.label} value={text} options={f.options ?? []} onValueChange={(v) => form.setValue(f.key, v)} />
  } else if (f.kind === 'password') {
    const saved = isSecretKey(f.key) && form.draft.savedSecrets.includes(secretName(f.key))
    control = <PasswordField id={id} value={text} placeholder={saved ? '•••••••• (guardada)' : f.placeholder} onChange={(v) => form.setValue(f.key, v)} />
  } else if (f.kind === 'textarea') {
    control = (
      <textarea
        id={id}
        rows={3}
        value={text}
        placeholder={f.placeholder}
        aria-invalid={!!error || undefined}
        onChange={(e) => form.setValue(f.key, e.target.value)}
        onBlur={onBlur}
        className={cn('w-full resize-y rounded border bg-bg px-2 py-1.5 font-mono text-[length:var(--fs-ui-sm)] text-text outline-none placeholder:text-faint focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent', error ? 'border-error' : 'border-border')}
      />
    )
  } else {
    const isNumber = f.kind === 'number'
    const input = (
      <Input
        id={id}
        mono
        autoComplete="off"
        spellCheck={false}
        inputMode={isNumber ? 'numeric' : undefined}
        placeholder={f.placeholder}
        value={isNumber && Number(value) === 0 ? '' : text}
        invalid={!!error}
        onChange={(e) => form.setValue(f.key, isNumber ? Number(e.target.value.replace(/\D/g, '')) : e.target.value)}
        onBlur={onBlur}
      />
    )
    control = f.kind === 'file' ? (
      <div className="flex gap-1.5">
        {input}
        <Button onClick={() => void form.browse(f)} aria-label={`Examinar: ${f.label}`}><FolderOpen size={13} />{txt.fieldControl.browse}</Button>
      </div>
    ) : input
  }

  return (
    <Field label={label} htmlFor={id} error={error} hint={f.help}>
      {control}
    </Field>
  )
}
