import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Button, Checkbox, Dialog, Field } from '@/app/components/ui'
import { secretName } from '../engines/fieldValues'
import { useSecretPromptStore } from '../state/secretPromptStore'
import PasswordField from './form/PasswordField'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

/** Pide las contraseñas que no se guardaron, justo antes de conectar. Se monta una vez en la app. */
export default function SecretPromptDialog() {
  const request = useSecretPromptStore((s) => s.request)
  return request ? <PromptBody key={request.connection.id} /> : null
}

function PromptBody() {
  const { request, set } = useSecretPromptStore()
  const [values, setValues] = useState<Record<string, string>>({})
  const [remember, setRemember] = useState(false)
  if (!request) return null
  const { connection, fields, resolve } = request

  const finish = (ok: boolean) => {
    set(null)
    resolve(ok ? { secrets: Object.fromEntries(fields.map((f) => [secretName(f.key), values[f.key] ?? ''])), remember } : null)
  }
  const missingRequired = fields.some((f) => f.required && !values[f.key])

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && finish(false)}
      title={txt.secretPromptDialog.connectTo(connection.name)}
      description={txt.secretPromptDialog.thisConnectionDoesntSaveIts}
      footer={
        <>
          <Button variant="ghost" onClick={() => finish(false)}>{common.cancel}</Button>
          <Button variant="primary" disabled={missingRequired} onClick={() => finish(true)}>{txt.secretPromptDialog.connect}</Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!missingRequired) finish(true) }}>
        {fields.map((f, i) => (
          <Field key={f.key} label={f.required ? `${f.label} *` : f.label} htmlFor={`prompt-${i}`}>
            <PasswordField id={`prompt-${i}`} autoFocus={i === 0} value={values[f.key] ?? ''} onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />
          </Field>
        ))}
        <p className="flex items-center gap-1.5 text-[11px] text-faint"><KeyRound size={12} />{txt.secretPromptDialog.user} <span className="font-mono">{connection.user || '—'}</span></p>
        <Checkbox size="sm" label={txt.secretPromptDialog.rememberInTheSystemKeychain} checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
